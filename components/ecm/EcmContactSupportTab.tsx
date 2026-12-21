"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Headphones,
  MessageCircle,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Smile,
  Star,
  Ticket,
  Upload,
  X,
} from "lucide-react";
import {
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_ATTACHMENTS_MAX_COUNT,
  SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES,
} from "@/lib/ecm/ecmUploadLimits";
import {
  formatSupportFileSize,
  formatSupportRelativeTime,
  getUsSupportHoursStatus,
  SupportAttachment,
  SupportChatMessage,
  SupportPriority,
  SupportStatus,
  SupportThreadState,
  UsSupportHoursInfo,
} from "@/lib/ecm/ecmSupportTypes";
import { EcmWorkspaceState } from "@/lib/ecm/ecmTypes";
import "@/components/ecm/EcmSupportCenterStyles.css";

type SupportNavSection = "live_chat" | "tickets" | "submit" | "kb";
type TicketStatusFilter = "all" | "open" | "pending" | "resolved";

interface PendingAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

const SUPPORT_TOPICS = [
  "Certificate Uploads & Verification",
  "Sales Tax & Nexus Compliance",
  "Billing & 14-Day Trial",
  "Buyer Upload Portal",
  "Reports & Audit Exports",
  "Team & Permissions",
  "Bug / Technical Issue",
  "Other",
];

const QUICK_EMOJIS = ["👍", "🙏", "✅", "📄", "😊", "❓"];

const KNOWLEDGE_BASE_GUIDES = [
  {
    title: "50-State Exemption Certificate Guides",
    desc: "Official form rules, Good Faith checklists, and renewal windows for every US state.",
    href: "/learn/",
    tag: "State Rules",
  },
  {
    title: "California SB 122 & Direct-Pay Permits",
    desc: "How to track CDTFA-230 resale forms and $5M Direct Payment Permits for 2027 compliance.",
    href: "/california-sb-122-5m-direct-pay/",
    tag: "California",
  },
  {
    title: "Colorado HB 26-1223 & Negotiated MSAs",
    desc: "Managing Colorado DR 5002 resale certificates and negotiated enterprise software exemptions.",
    href: "/colorado-negotiated-license-exemption/",
    tag: "Colorado",
  },
  {
    title: "Exemption FAQs & Audit Readiness",
    desc: "Answers on buyer upload portals, automated renewal reminders, and 1-click Audit ZIPs.",
    href: "/exemptions/#faq",
    tag: "FAQ",
  },
];

function priorityLabel(priority?: SupportPriority): string {
  switch (priority) {
    case "urgent":
      return "Urgent";
    case "high":
      return "High";
    case "medium":
      return "Medium";
    default:
      return "Normal";
  }
}

function statusLabel(status?: SupportStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "resolved":
      return "Resolved";
    default:
      return "Open";
  }
}

function readFilesAsAttachments(
  files: FileList | File[],
  existing: PendingAttachment[],
  onToast: (msg: string) => void
): Promise<PendingAttachment[]> {
  return new Promise((resolve) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) {
      resolve(existing);
      return;
    }

    const next = [...existing];
    let totalBytes = next.reduce((acc, item) => acc + item.sizeBytes, 0);
    const allowedMimes = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
    const toRead: File[] = [];

    for (const file of fileArr) {
      if (next.length + toRead.length >= SUPPORT_ATTACHMENTS_MAX_COUNT) {
        onToast(`You can attach up to ${SUPPORT_ATTACHMENTS_MAX_COUNT} files per message.`);
        break;
      }
      if (!allowedMimes.has(file.type)) {
        onToast(`Unsupported file type for "${file.name}". Please upload PDF, PNG, JPG, or WebP.`);
        continue;
      }
      if (file.size > SUPPORT_ATTACHMENT_MAX_BYTES) {
        onToast(`"${file.name}" exceeds the 3 MB single-file limit.`);
        continue;
      }
      if (totalBytes + file.size > SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES) {
        onToast("Total attachments per message must stay under 3 MB.");
        break;
      }
      totalBytes += file.size;
      toRead.push(file);
    }

    if (toRead.length === 0) {
      resolve(next);
      return;
    }

    let remaining = toRead.length;
    for (const file of toRead) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          next.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            dataUrl: reader.result,
          });
        }
        remaining -= 1;
        if (remaining === 0) resolve(next);
      };
      reader.onerror = () => {
        remaining -= 1;
        if (remaining === 0) resolve(next);
      };
      reader.readAsDataURL(file);
    }
  });
}

const IsolatedChatComposer = React.memo(function IsolatedChatComposer({
  placeholder,
  submitLabel,
  disabled,
  minHeight,
  onSend,
  onToast,
}: {
  placeholder: string;
  submitLabel: string;
  disabled?: boolean;
  minHeight?: string;
  onSend: (text: string, attachments: PendingAttachment[]) => void;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [showEmoji, setShowEmoji] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const triggerSend = () => {
    if (disabled) return;
    const clean = draft.trim();
    if (!clean && attachments.length === 0) return;
    const sendAtts = attachments;
    setDraft("");
    setAttachments([]);
    setShowEmoji(false);
    onSend(clean, sendAtts);
  };

  return (
    <form
      className="stc-sup-reply-box"
      onSubmit={(e) => {
        e.preventDefault();
        triggerSend();
      }}
    >
      <textarea
        className="stc-sup-reply-textarea"
        style={minHeight ? { minHeight } : undefined}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            triggerSend();
          }
        }}
        placeholder={placeholder}
      />

      {attachments.length > 0 && (
        <div className="stc-sup-pending-files">
          {attachments.map((att) => (
            <span key={att.id} className="stc-sup-file-chip">
              <Paperclip size={11} />
              <span>{att.fileName}</span>
              <button
                type="button"
                aria-label={`Remove ${att.fileName}`}
                onClick={() =>
                  setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="stc-sup-reply-bar">
        <div className="stc-sup-reply-tools">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
            style={{ display: "none" }}
            onChange={async (e) => {
              if (!e.target.files) return;
              const next = await readFilesAsAttachments(e.target.files, attachments, onToast);
              setAttachments(next);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="stc-sup-icon-btn"
            title="Attach PDF or image"
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip size={17} />
          </button>
          <button
            type="button"
            className="stc-sup-icon-btn"
            title="Insert emoji"
            onClick={() => setShowEmoji((prev) => !prev)}
          >
            <Smile size={17} />
          </button>
          <span className="stc-sup-enter-hint">Enter to send · Shift+Enter for new line</span>
        </div>

        {showEmoji && (
          <div className="stc-sup-emoji-pop">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                className="stc-sup-emoji-btn"
                onClick={() => {
                  setDraft((prev) => `${prev}${prev ? " " : ""}${em}`);
                  setShowEmoji(false);
                }}
              >
                {em}
              </button>
            ))}
          </div>
        )}

        <button
          type="submit"
          className="stc-sup-btn-primary"
          disabled={Boolean(disabled) || (!draft.trim() && attachments.length === 0)}
        >
          <Send size={14} /> {submitLabel}
        </button>
      </div>
    </form>
  );
});

export function EcmContactSupportTab({
  ws,
  onToast,
  onBackToSettings,
}: {
  ws: EcmWorkspaceState;
  onToast: (msg: string) => void;
  onBackToSettings?: () => void;
}) {
  const [section, setSection] = useState<SupportNavSection>("tickets");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportThreadState[]>([]);
  const [liveChat, setLiveChat] = useState<SupportThreadState | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<TicketStatusFilter>("all");

  // Ticket reply composer
  const [replyText, setReplyText] = useState("");
  const [replyAttachments, setReplyAttachments] = useState<PendingAttachment[]>([]);
  const [replyBusy, setReplyBusy] = useState(false);
  const [showReplyEmoji, setShowReplyEmoji] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const replyFileRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  // Submit a Request form
  const [reqTopic, setReqTopic] = useState(SUPPORT_TOPICS[0]);
  const [reqPriority, setReqPriority] = useState<SupportPriority>("normal");
  const [reqSubject, setReqSubject] = useState("");
  const [reqMessage, setReqMessage] = useState("");
  const [reqAttachments, setReqAttachments] = useState<PendingAttachment[]>([]);
  const [reqBusy, setReqBusy] = useState(false);
  const reqFileRef = useRef<HTMLInputElement | null>(null);

  // Live Chat state
  const [chatTopic, setChatTopic] = useState(SUPPORT_TOPICS[0]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatAttachments, setChatAttachments] = useState<PendingAttachment[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [showChatEmoji, setShowChatEmoji] = useState(false);
  const chatFileRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Star rating state (for resolved tickets / ended live chats)
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Knowledge Base search
  const [kbQuery, setKbQuery] = useState("");

  const selectedTicketIdRef = useRef<string | null>(selectedTicketId);
  useEffect(() => {
    selectedTicketIdRef.current = selectedTicketId;
  }, [selectedTicketId]);

  const isReadOnlyViewer = ws.org.memberRole === "viewer";
  const [hoursInfo, setHoursInfo] = useState<UsSupportHoursInfo>(() => getUsSupportHoursStatus());
  const userInitial = useMemo(() => {
    const raw = ws.org.fullName || ws.org.memberName || ws.org.email || "Y";
    return raw.trim().charAt(0).toUpperCase() || "Y";
  }, [ws.org.fullName, ws.org.memberName, ws.org.email]);

  const loadSupportData = useCallback(async (silent = false, targetId?: string) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ mark_read: "1" });
      if (targetId) qs.set("ticket_id", targetId);
      const res = await fetch(`/api/ecm/support/messages/?${qs.toString()}`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        supportStatus?: UsSupportHoursInfo;
        tickets?: SupportThreadState[];
        liveChat?: SupportThreadState | null;
        thread?: SupportThreadState | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (!silent) setError(data.error || "Could not load support conversations.");
        return;
      }
      setError(null);
      if (data.supportStatus) setHoursInfo(data.supportStatus);
      const nextTickets = Array.isArray(data.tickets) ? data.tickets : [];
      setTickets(nextTickets);
      setLiveChat(data.liveChat || null);

      if (!selectedTicketIdRef.current && nextTickets.length > 0) {
        setSelectedTicketId(nextTickets[0].ticketId);
      } else if (
        selectedTicketIdRef.current &&
        nextTickets.length > 0 &&
        !nextTickets.some((t) => t.ticketId === selectedTicketIdRef.current)
      ) {
        setSelectedTicketId(nextTickets[0].ticketId);
      }
    } catch {
      if (!silent) setError("Could not reach the support server right now.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSupportData(false);
  }, [loadSupportData]);

  // Poll every 15s (live chat) or 30s (tickets) while visible, and refresh immediately on tab focus
  useEffect(() => {
    if (section !== "live_chat" && section !== "tickets") return;
    const pollMs = section === "live_chat" ? 4_000 : 20_000;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void loadSupportData(true, selectedTicketIdRef.current || undefined);
    }, pollMs);
    const onVisibility = () => {
      if (!document.hidden) {
        void loadSupportData(true, selectedTicketIdRef.current || undefined);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [section, loadSupportData]);

  const ticketCounts = useMemo(() => {
    let open = 0;
    let pending = 0;
    let resolved = 0;
    for (const t of tickets) {
      if (t.status === "resolved") resolved += 1;
      else if (t.status === "pending") pending += 1;
      else open += 1;
    }
    return { all: tickets.length, open, pending, resolved };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    if (statusFilter === "all") return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  const activeTicket = useMemo(() => {
    if (filteredTickets.length === 0) {
      return tickets.find((t) => t.ticketId === selectedTicketId) || tickets[0] || null;
    }
    return filteredTickets.find((t) => t.ticketId === selectedTicketId) || filteredTickets[0] || null;
  }, [filteredTickets, tickets, selectedTicketId]);

  useEffect(() => {
    setReviewRating(0);
    setReviewComment("");
  }, [activeTicket?.ticketId]);

  useEffect(() => {
    if (section === "tickets" && activeTicket) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeTicket?.messages.length, activeTicket, section]);

  useEffect(() => {
    if (section === "live_chat" && liveChat) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [liveChat?.messages.length, liveChat, section]);

  const filteredKbGuides = useMemo(() => {
    const q = kbQuery.trim().toLowerCase();
    if (!q) return KNOWLEDGE_BASE_GUIDES;
    return KNOWLEDGE_BASE_GUIDES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.desc.toLowerCase().includes(q) ||
        g.tag.toLowerCase().includes(q)
    );
  }, [kbQuery]);

  // ---------- Handlers ----------
  const handleSendTicketReply = async (clean: string, atts: PendingAttachment[]) => {
    if (!activeTicket) return;
    if (!clean && atts.length === 0) return;
    setError(null);
    const targetId = activeTicket.ticketId;
    const optimisticMsg: SupportChatMessage = {
      id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: "user",
      senderName: ws.org.fullName || ws.org.memberName || ws.org.email || "You",
      text: clean || `Attached ${atts.map((a) => a.fileName).join(", ")}`,
      createdAt: new Date().toISOString(),
    };
    setTickets((prev) =>
      prev.map((t) =>
        t.ticketId === targetId
          ? { ...t, status: "open", messages: [...t.messages, optimisticMsg] }
          : t
      )
    );
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "send",
          ticket_id: targetId,
          message: clean,
          attachments: atts.map((a) => ({
            fileName: a.fileName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tickets?: SupportThreadState[];
        liveChat?: SupportThreadState | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not send your reply right now.");
        return;
      }
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
    } catch {
      setError("Network error while sending reply.");
    }
  };

  const handleToggleTicketResolved = async (ticket: SupportThreadState) => {
    if (statusBusy) return;
    setStatusBusy(true);
    setError(null);
    const nextAction = ticket.status === "resolved" ? "reopen_ticket" : "close_ticket";
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: nextAction, ticket_id: ticket.ticketId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tickets?: SupportThreadState[];
        liveChat?: SupportThreadState | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not update ticket status.");
        return;
      }
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
      onToast(
        nextAction === "close_ticket"
          ? `Ticket ${ticket.ticketId} marked as resolved.`
          : `Ticket ${ticket.ticketId} reopened.`
      );
    } catch {
      setError("Network error while updating ticket status.");
    } finally {
      setStatusBusy(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqSubject.trim() || !reqMessage.trim() || reqBusy) return;
    setReqBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "start_ticket",
          kind: "ticket",
          topic: reqTopic,
          priority: reqPriority,
          subject: reqSubject.trim(),
          message: reqMessage.trim(),
          attachments: reqAttachments.map((a) => ({
            fileName: a.fileName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        thread?: SupportThreadState;
        tickets?: SupportThreadState[];
        liveChat?: SupportThreadState | null;
        emailedSupport?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.thread) {
        setError(data.error || "Could not create your support ticket.");
        return;
      }
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
      setSelectedTicketId(data.thread.ticketId);
      setStatusFilter("all");
      setReqSubject("");
      setReqMessage("");
      setReqPriority("normal");
      setReqAttachments([]);
      setSection("tickets");
      onToast(
        data.emailedSupport === false
          ? `Support ticket ${data.thread.ticketId} saved in your ticket portal. We could not send the email alert. Your ticket is saved in the portal.`
          : `Support ticket ${data.thread.ticketId} created.`
      );
    } catch {
      setError("Network error while creating support ticket.");
    } finally {
      setReqBusy(false);
    }
  };

  const handleStartLiveChat = async () => {
    if (chatBusy) return;
    setChatBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "start_live_chat",
          topic: chatTopic,
          message: chatDraft.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        liveChat?: SupportThreadState | null;
        tickets?: SupportThreadState[];
        emailedSupport?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not start live chat right now.");
        return;
      }
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      setChatDraft("");
      onToast(data.emailedSupport === false
        ? "Chat started, but the support email alert could not be sent."
        : "Live chat started.");
    } catch {
      setError("Network error while starting live chat.");
    } finally {
      setChatBusy(false);
    }
  };

  const handleSendLiveChat = async (clean: string, atts: PendingAttachment[]) => {
    if (!clean && atts.length === 0) return;
    setError(null);
    const nowIso = new Date().toISOString();
    const optimisticMsg: SupportChatMessage = {
      id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: "user",
      senderName: ws.org.fullName || ws.org.memberName || ws.org.email || "You",
      text: clean || `Attached ${atts.map((a) => a.fileName).join(", ")}`,
      createdAt: nowIso,
    };
    setLiveChat((prev) => {
      if (prev && prev.status !== "resolved") {
        return {
          ...prev,
          status: "open",
          updatedAt: nowIso,
          messages: [...prev.messages, optimisticMsg],
        };
      }
      return {
        ticketId: `CHAT-PENDING`,
        kind: "live_chat",
        topic: chatTopic || "Live Chat",
        subject: "Live Support Chat",
        priority: "normal",
        orgId: ws.org.id,
        companyName: ws.org.companyName || "Workspace",
        userEmail: ws.org.email || "",
        userName: ws.org.fullName || ws.org.memberName || "You",
        mode: "built_in",
        status: "open",
        supportAgentName: "SaaSTaxCalc Support",
        unreadByUser: 0,
        unreadByAdmin: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [optimisticMsg],
      };
    });
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "send_live_chat",
          message: clean,
          attachments: atts.map((a) => ({
            fileName: a.fileName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        liveChat?: SupportThreadState | null;
        tickets?: SupportThreadState[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not send live chat message.");
        return;
      }
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      if (clean) {
        window.setTimeout(() => {
          void loadSupportData(true, selectedTicketIdRef.current || undefined);
        }, 1400);
      }
    } catch {
      setError("Network error while sending live chat message.");
    }
  };

  const handleEndLiveChat = async () => {
    if (!liveChat || liveChat.status === "resolved" || chatBusy) return;
    setChatBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "end_chat", ticket_id: liveChat.ticketId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        liveChat?: SupportThreadState | null;
        tickets?: SupportThreadState[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not end live chat.");
        return;
      }
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      onToast("Live chat ended.");
    } catch {
      setError("Network error while ending live chat.");
    } finally {
      setChatBusy(false);
    }
  };

  const handleSubmitReview = async (threadId: string) => {
    if (!reviewRating || reviewBusy) return;
    setReviewBusy(true);
    try {
      const res = await fetch("/api/ecm/support/messages/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "submit_review",
          ticket_id: threadId,
          rating: reviewRating,
          review_comment: reviewComment.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tickets?: SupportThreadState[];
        liveChat?: SupportThreadState | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast(data.error || "Could not submit your rating.");
        return;
      }
      if (Array.isArray(data.tickets)) setTickets(data.tickets);
      if (data.liveChat !== undefined) setLiveChat(data.liveChat);
      setReviewRating(0);
      setReviewComment("");
      onToast("Thanks for rating your support experience!");
    } finally {
      setReviewBusy(false);
    }
  };

  const renderAttachment = (att: SupportAttachment) => {
    const isImg = att.mimeType.startsWith("image/") && att.dataUrl;
    return (
      <div key={att.id}>
        {isImg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={att.dataUrl} alt={att.fileName} className="stc-sup-inline-img" />
        )}
        {att.dataUrl && (
          <a
            href={att.dataUrl}
            download={att.fileName}
            target="_blank"
            rel="noopener noreferrer"
            className="stc-sup-attachment-card"
          >
            <div className="stc-sup-attachment-left">
              <span className="stc-sup-attachment-ico">
                <FileText size={16} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="stc-sup-attachment-name">{att.fileName}</div>
                {att.sizeBytes > 0 && (
                  <div className="stc-sup-attachment-size">
                    {formatSupportFileSize(att.sizeBytes)}
                  </div>
                )}
              </div>
            </div>
            <Download size={16} color="#465347" style={{ flexShrink: 0 }} />
          </a>
        )}
      </div>
    );
  };

  const activeTopTab =
    section === "kb" ? "kb" : section === "submit" ? "submit" : "support";

  return (
    <div className="stc-sup-shell">
      {/* Top Header Bar */}
      <header className="stc-sup-topbar">
        <div className="stc-sup-brand-wrap">
          <span className="stc-sup-brand">SaaSTaxCalc</span>
          {onBackToSettings && (
            <button
              type="button"
              className="stc-sup-back-btn"
              onClick={onBackToSettings}
            >
              <ArrowLeft size={13} /> Settings
            </button>
          )}
        </div>

        <nav className="stc-sup-top-nav" aria-label="Support Navigation">
          <button
            type="button"
            className={`stc-sup-top-tab ${activeTopTab === "support" ? "active" : ""}`}
            onClick={() => setSection("tickets")}
          >
            Support
          </button>
          <button
            type="button"
            className={`stc-sup-top-tab ${activeTopTab === "kb" ? "active" : ""}`}
            onClick={() => setSection("kb")}
          >
            Knowledge Base
          </button>
          {!isReadOnlyViewer && (
            <button
              type="button"
              className={`stc-sup-top-tab ${activeTopTab === "submit" ? "active" : ""}`}
              onClick={() => setSection("submit")}
            >
              Submit a Request
            </button>
          )}
        </nav>

        <div className="stc-sup-online">
          <div className="stc-sup-online-row">
            <span
              className={`stc-sup-online-dot ${hoursInfo.isOnline ? "" : "offline"}`}
              aria-hidden="true"
            />
            <span>{hoursInfo.statusHeadline}</span>
          </div>
          <span className="stc-sup-online-sub">{hoursInfo.statusSubtext}</span>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="stc-sup-body">
        {/* Left Support Sidebar */}
        <aside className="stc-sup-sidebar" aria-label="Support Sections">
          <div className="stc-sup-side-heading">Support</div>

          <nav className="stc-sup-side-nav">
            {!isReadOnlyViewer && (
              <button
                type="button"
                className={`stc-sup-nav-item ${section === "live_chat" ? "active" : ""}`}
                onClick={() => setSection("live_chat")}
              >
                <span className="stc-sup-nav-left">
                  <MessageCircle size={18} className="stc-sup-nav-ico" />
                  <span className="stc-sup-nav-text">
                    <span className="stc-sup-nav-label">Live Chat</span>
                    <span className="stc-sup-nav-sub">Chat with our team</span>
                  </span>
                </span>
              </button>
            )}

            <button
              type="button"
              className={`stc-sup-nav-item ${section === "tickets" ? "active" : ""}`}
              onClick={() => setSection("tickets")}
            >
              <span className="stc-sup-nav-left">
                <Ticket size={18} className="stc-sup-nav-ico" />
                <span className="stc-sup-nav-text">
                  <span className="stc-sup-nav-label">My Tickets</span>
                  <span className="stc-sup-nav-sub">Track your requests</span>
                </span>
              </span>
              <span className="stc-sup-nav-badge">{tickets.length}</span>
            </button>

            {!isReadOnlyViewer && (
              <button
                type="button"
                className={`stc-sup-nav-item ${section === "submit" ? "active" : ""}`}
                onClick={() => setSection("submit")}
              >
                <span className="stc-sup-nav-left">
                  <FileText size={18} className="stc-sup-nav-ico" />
                  <span className="stc-sup-nav-text">
                    <span className="stc-sup-nav-label">Submit a Request</span>
                    <span className="stc-sup-nav-sub">Create a new ticket</span>
                  </span>
                </span>
              </button>
            )}

            <button
              type="button"
              className={`stc-sup-nav-item ${section === "kb" ? "active" : ""}`}
              onClick={() => setSection("kb")}
            >
              <span className="stc-sup-nav-left">
                <BookOpen size={18} className="stc-sup-nav-ico" />
                <span className="stc-sup-nav-text">
                  <span className="stc-sup-nav-label">Knowledge Base</span>
                  <span className="stc-sup-nav-sub">Find helpful guides</span>
                </span>
              </span>
            </button>
          </nav>

          {/* Bottom Sidebar Helper Cards */}
          <div className="stc-sup-side-cards">
            <div className="stc-sup-help-box">
              <h4>Need quick help?</h4>
              <p>Browse our knowledge base or start a live chat.</p>
              <button
                type="button"
                className="stc-sup-help-cta"
                onClick={() => setSection("kb")}
              >
                Visit Knowledge Base <ArrowRight size={14} />
              </button>
            </div>

            {!isReadOnlyViewer && (
              <button
                type="button"
                className="stc-sup-still-help"
                onClick={() => setSection("live_chat")}
              >
                <span className="stc-sup-still-ico">
                  <Headphones size={17} />
                </span>
                <div>
                  <div className="stc-sup-still-title">Still need help?</div>
                  <div className="stc-sup-still-sub">We&apos;re here to assist you.</div>
                </div>
              </button>
            )}
          </div>
        </aside>

        {/* Right Workspace Content */}
        <main className="stc-sup-main">
          {error && (
            <div className="stc-sup-error" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="stc-sup-icon-btn"
                aria-label="Dismiss error"
                onClick={() => setError(null)}
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* ================================================================
              VIEW 1: MY TICKETS (Matches Attached Mockup Layout)
              ================================================================ */}
          {section === "tickets" && (
            <>
              {/* Top CTA Banner */}
              {isReadOnlyViewer ? (
                <div className="stc-sup-cta-banner">
                  <div className="stc-sup-cta-left">
                    <span className="stc-sup-cta-ico">
                      <Headphones size={19} />
                    </span>
                    <div>
                      <div className="stc-sup-cta-title">Read-only auditor view</div>
                      <div className="stc-sup-cta-sub">
                        You can review workspace support tickets and browse the Knowledge Base, but cannot create, reply to, or close tickets.
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="stc-sup-cta-banner">
                  <div className="stc-sup-cta-left">
                    <span className="stc-sup-cta-ico">
                      <Headphones size={19} />
                    </span>
                    <div>
                      <div className="stc-sup-cta-title">Need to create a new request?</div>
                      <div className="stc-sup-cta-sub">
                        Use our <strong>Submit a Request</strong> form to open a new ticket.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="stc-sup-btn-primary"
                    onClick={() => setSection("submit")}
                  >
                    <Plus size={15} /> Submit a Request <ArrowRight size={14} />
                  </button>
                </div>
              )}

              {/* Split Pane: Ticket List (Left) + Selected Ticket Thread (Right) */}
              <div className="stc-sup-tickets-split">
                {/* Left Column: My Tickets */}
                <section className="stc-sup-tickets-col">
                  <div className="stc-sup-section-head">
                    <div>
                      <h1 className="stc-sup-h1">My Tickets</h1>
                      <p className="stc-sup-sub">Tickets are visible to everyone in your workspace.</p>
                    </div>
                    <button
                      type="button"
                      className="stc-sup-btn-secondary"
                      onClick={() => void loadSupportData(false, activeTicket?.ticketId)}
                      title="Refresh tickets"
                    >
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>

                  {/* Status Filter Pills */}
                  <div className="stc-sup-filter-row" role="tablist" aria-label="Filter tickets">
                    {(
                      [
                        { id: "all", label: `All (${ticketCounts.all})` },
                        { id: "open", label: `Open (${ticketCounts.open})` },
                        { id: "pending", label: `Pending (${ticketCounts.pending})` },
                        { id: "resolved", label: `Resolved (${ticketCounts.resolved})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === tab.id}
                        className={`stc-sup-filter-pill ${statusFilter === tab.id ? "active" : ""}`}
                        onClick={() => setStatusFilter(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Ticket Cards */}
                  <div className="stc-sup-ticket-list">
                    {loading && tickets.length === 0 ? (
                      <div className="stc-sup-card stc-sup-empty">Loading your tickets…</div>
                    ) : filteredTickets.length === 0 ? (
                      <div className="stc-sup-card stc-sup-empty">
                        <Ticket size={24} color="#7c897d" />
                        <div>
                          {tickets.length === 0
                            ? "You haven't opened any support tickets yet."
                            : "No tickets match this filter."}
                        </div>
                        {!isReadOnlyViewer && (
                          <button
                            type="button"
                            className="stc-sup-btn-primary"
                            onClick={() => setSection("submit")}
                          >
                            <Plus size={14} /> Submit a Request
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredTickets.map((t) => {
                        const isSelected = activeTicket?.ticketId === t.ticketId;
                        const lastMsg = t.messages[t.messages.length - 1];
                        return (
                          <button
                            key={t.ticketId}
                            type="button"
                            className={`stc-sup-ticket-card ${isSelected ? "active" : ""}`}
                            onClick={() => setSelectedTicketId(t.ticketId)}
                          >
                            <div className="stc-sup-ticket-card-left">
                              <span className="stc-sup-ticket-id">{t.ticketId}</span>
                              <span className="stc-sup-ticket-title">{t.subject}</span>
                              {lastMsg?.text && (
                                <span className="stc-sup-ticket-preview">{lastMsg.text}</span>
                              )}
                              <span className="stc-sup-ticket-time">
                                <Clock size={12} /> {formatSupportRelativeTime(t.updatedAt)}
                              </span>
                            </div>

                            <div className="stc-sup-ticket-badges">
                              <span className={`stc-sup-pill prio-${t.priority}`}>
                                {priorityLabel(t.priority)}
                              </span>
                              <span className={`stc-sup-pill status-${t.status}`}>
                                {statusLabel(t.status)}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </section>

                {/* Right Column: Ticket Detail & Reply */}
                <section className="stc-sup-card stc-sup-detail-card">
                  {!activeTicket ? (
                    <div className="stc-sup-empty" style={{ margin: "auto" }}>
                      <Headphones size={28} color="#7c897d" />
                      <strong>Select a ticket to view the conversation</strong>
                      <span>Or open a new request anytime and our team will reply shortly.</span>
                    </div>
                  ) : (
                    <>
                      <div className="stc-sup-detail-topbar">
                        <button
                          type="button"
                          className="stc-sup-back-link"
                          onClick={() => setStatusFilter("all")}
                        >
                          <ArrowLeft size={14} /> Back to My Tickets
                        </button>

                        {!isReadOnlyViewer && (
                          <button
                            type="button"
                            className="stc-sup-btn-secondary"
                            disabled={statusBusy}
                            onClick={() => void handleToggleTicketResolved(activeTicket)}
                          >
                            {activeTicket.status === "resolved" ? (
                              <>
                                <RotateCcw size={13} /> Reopen Ticket
                              </>
                            ) : (
                              <>
                                <CheckCircle2 size={13} /> Mark Resolved
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="stc-sup-detail-head">
                        <h2 className="stc-sup-detail-title">
                          {activeTicket.ticketId} &nbsp;{activeTicket.subject}
                        </h2>
                        <span className={`stc-sup-pill prio-${activeTicket.priority}`}>
                          {priorityLabel(activeTicket.priority)}
                        </span>
                      </div>

                      <div className="stc-sup-detail-meta">
                        <span className={`stc-sup-pill status-${activeTicket.status}`}>
                          {statusLabel(activeTicket.status)}
                        </span>
                        <span>Created {formatSupportRelativeTime(activeTicket.createdAt)}</span>
                        {activeTicket.topic && <span>· {activeTicket.topic}</span>}
                      </div>

                      {/* Conversation Messages */}
                      <div className="stc-sup-thread-feed">
                        {activeTicket.messages.map((msg) => {
                          if (msg.sender === "system") {
                            return (
                              <div key={msg.id} className="stc-sup-entry is-system">
                                <span className="stc-sup-system-pill">{msg.text}</span>
                              </div>
                            );
                          }
                          const isUser = msg.sender === "user";
                          return (
                            <div key={msg.id} className={`stc-sup-entry ${isUser ? "is-user" : ""}`}>
                              <span className={`stc-sup-avatar ${isUser ? "is-user" : ""}`}>
                                {isUser ? userInitial : "S"}
                              </span>
                              <div className="stc-sup-entry-body">
                                <div className="stc-sup-entry-head">
                                  <span className="stc-sup-entry-author">
                                    {isUser ? "You" : msg.senderName || "SaaSTaxCalc Support"}
                                  </span>
                                  <span className="stc-sup-entry-time">
                                    {formatSupportRelativeTime(msg.createdAt)}
                                  </span>
                                </div>
                                {msg.text && (
                                  <div
                                    className={`stc-sup-entry-bubble ${isUser ? "" : "is-support"}`}
                                  >
                                    {msg.text}
                                  </div>
                                )}
                                {msg.attachments?.map(renderAttachment)}
                              </div>
                            </div>
                          );
                        })}
                        <div ref={threadEndRef} />
                      </div>

                      {/* Optional Rating Box when Resolved */}
                      {!isReadOnlyViewer && activeTicket.status === "resolved" && !activeTicket.rating && (
                        <div className="stc-sup-review-box">
                          <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#111a16" }}>
                            How was our support on this ticket?
                          </div>
                          <div className="stc-sup-stars">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                className={`stc-sup-star-btn ${reviewRating >= n ? "filled" : ""}`}
                                aria-label={`Rate ${n} out of 5`}
                                onClick={() => setReviewRating(n)}
                              >
                                <Star
                                  size={18}
                                  fill={reviewRating >= n ? "currentColor" : "none"}
                                />
                              </button>
                            ))}
                          </div>
                          {reviewRating > 0 && (
                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                              <input
                                type="text"
                                className="stc-sup-input"
                                style={{ flex: "1 1 180px", padding: "7px 10px" }}
                                value={reviewComment}
                                onChange={(e) => setReviewComment(e.target.value)}
                                placeholder="Optional feedback..."
                              />
                              <button
                                type="button"
                                className="stc-sup-btn-primary"
                                disabled={reviewBusy}
                                onClick={() => void handleSubmitReview(activeTicket.ticketId)}
                              >
                                {reviewBusy ? "Saving…" : "Submit Rating"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Reply Composer */}
                      {!isReadOnlyViewer && (
                        <IsolatedChatComposer
                          placeholder="Type your reply here..."
                          submitLabel="Send Reply"
                          disabled={replyBusy}
                          onSend={(text, atts) => void handleSendTicketReply(text, atts)}
                          onToast={onToast}
                        />
                      )}
                    </>
                  )}
                </section>
              </div>
            </>
          )}

          {/* ================================================================
              VIEW 2: LIVE CHAT
              ================================================================ */}
          {!isReadOnlyViewer && section === "live_chat" && (
            <section className="stc-sup-card stc-sup-chat-card">
              <div className="stc-sup-chat-head">
                <div>
                  <div className="stc-sup-chat-title">
                    <span
                      className={`stc-sup-online-dot ${hoursInfo.isOnline ? "" : "offline"}`}
                    />
                    <span>Live Support Chat</span>
                  </div>
                  <div className="stc-sup-chat-sub">
                    {hoursInfo.hoursLabel} · {hoursInfo.statusSubtext} · Visible to everyone in your workspace
                  </div>
                </div>

                {liveChat && liveChat.status !== "resolved" ? (
                  <button
                    type="button"
                    className="stc-sup-btn-secondary"
                    disabled={chatBusy}
                    onClick={() => void handleEndLiveChat()}
                  >
                    End Chat
                  </button>
                ) : (
                  <button
                    type="button"
                    className="stc-sup-btn-primary"
                    disabled={chatBusy}
                    onClick={() => void handleStartLiveChat()}
                  >
                    <Plus size={14} /> Start New Chat
                  </button>
                )}
              </div>

              <div className="stc-sup-chat-feed">
                {!liveChat ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "14px", maxWidth: "560px" }}>
                    <div>
                      <strong style={{ fontSize: "15px", color: "#111a16" }}>
                        Choose a topic to start chatting with our team
                      </strong>
                      <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#5b685c" }}>
                        Select what you need help with and send your first message below. An AI
                        assistant answers right away; a teammate steps in when needed.
                      </p>
                    </div>
                    <div className="stc-sup-topic-chips">
                      {SUPPORT_TOPICS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`stc-sup-topic-chip ${chatTopic === t ? "selected" : ""}`}
                          onClick={() => setChatTopic(t)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  liveChat.messages.map((msg) => {
                    if (msg.sender === "system") {
                      return (
                        <div key={msg.id} className="stc-sup-entry is-system">
                          <span className="stc-sup-system-pill">{msg.text}</span>
                        </div>
                      );
                    }
                    const isUser = msg.sender === "user";
                    return (
                      <div key={msg.id} className={`stc-sup-entry ${isUser ? "is-user" : ""}`}>
                        <span className={`stc-sup-avatar ${isUser ? "is-user" : ""}`}>
                          {isUser ? userInitial : "S"}
                        </span>
                        <div className="stc-sup-entry-body">
                          <div className="stc-sup-entry-head">
                            <span className="stc-sup-entry-author">
                              {isUser ? "You" : msg.senderName || "SaaSTaxCalc Support"}
                            </span>
                            <span className="stc-sup-entry-time">
                              {formatSupportRelativeTime(msg.createdAt)}
                            </span>
                          </div>
                          {msg.text && (
                            <div
                              className={`stc-sup-entry-bubble ${isUser ? "" : "is-support"}`}
                            >
                              {msg.text}
                            </div>
                          )}
                          {msg.attachments?.map(renderAttachment)}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {liveChat && liveChat.status === "resolved" && !liveChat.rating && (
                <div style={{ padding: "0 18px 14px" }}>
                  <div className="stc-sup-review-box">
                    <div style={{ fontSize: "13px", fontWeight: 700, color: "#111a16" }}>
                      Chat ended — how was our support today?
                    </div>
                    <div className="stc-sup-stars">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`stc-sup-star-btn ${reviewRating >= n ? "filled" : ""}`}
                          aria-label={`Rate ${n} out of 5`}
                          onClick={() => setReviewRating(n)}
                        >
                          <Star
                            size={20}
                            fill={reviewRating >= n ? "currentColor" : "none"}
                          />
                        </button>
                      ))}
                    </div>
                    {reviewRating > 0 && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <input
                          type="text"
                          className="stc-sup-input"
                          style={{ flex: "1 1 180px", padding: "7px 10px" }}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Optional feedback for our team..."
                        />
                        <button
                          type="button"
                          className="stc-sup-btn-primary"
                          disabled={reviewBusy}
                          onClick={() => void handleSubmitReview(liveChat.ticketId)}
                        >
                          {reviewBusy ? "Saving…" : "Submit Rating"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {liveChat && liveChat.status === "resolved" && liveChat.rating && (
                <div style={{ padding: "0 18px 12px" }}>
                  <div className="stc-sup-review-thanks">
                    <Star size={14} fill="currentColor" />
                    <span>You rated this chat {liveChat.rating}/5 — thank you for your feedback!</span>
                  </div>
                </div>
              )}

              <div style={{ padding: "0 18px 18px" }}>
                <IsolatedChatComposer
                  placeholder="Type your message to SaaSTaxCalc Support..."
                  submitLabel="Send Message"
                  minHeight="56px"
                  disabled={chatBusy}
                  onSend={(text, atts) => void handleSendLiveChat(text, atts)}
                  onToast={onToast}
                />
              </div>
            </section>
          )}

          {/* ================================================================
              VIEW 3: SUBMIT A REQUEST
              ================================================================ */}
          {!isReadOnlyViewer && section === "submit" && (
            <form className="stc-sup-card stc-sup-form-card" onSubmit={handleSubmitRequest}>
              <div className="stc-sup-form-head">
                <span className="stc-sup-form-icon">
                  <FileText size={20} />
                </span>
                <div>
                  <h1 className="stc-sup-h1" style={{ fontSize: "21px" }}>
                    Submit a Request
                  </h1>
                  <p className="stc-sup-sub">
                    Your ticket and replies will be visible to everyone in your workspace.
                  </p>
                </div>
              </div>

              <div className="stc-sup-form-grid">
                <div className="stc-sup-field">
                  <label className="stc-sup-label" htmlFor="sup-req-topic">
                    Topic
                  </label>
                  <select
                    id="sup-req-topic"
                    className="stc-sup-select"
                    value={reqTopic}
                    onChange={(e) => setReqTopic(e.target.value)}
                  >
                    {SUPPORT_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="stc-sup-field">
                  <label className="stc-sup-label" htmlFor="sup-req-prio">
                    Priority
                  </label>
                  <select
                    id="sup-req-prio"
                    className="stc-sup-select"
                    value={reqPriority}
                    onChange={(e) => setReqPriority(e.target.value as SupportPriority)}
                  >
                    <option value="normal">Normal</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent (Audit / Deadline)</option>
                  </select>
                </div>
              </div>

              <div className="stc-sup-field">
                <label className="stc-sup-label" htmlFor="sup-req-subject">
                  Subject
                </label>
                <input
                  id="sup-req-subject"
                  type="text"
                  required
                  className="stc-sup-input"
                  value={reqSubject}
                  onChange={(e) => setReqSubject(e.target.value)}
                  placeholder="e.g., Certificate number mismatch on uploaded resale form"
                />
              </div>

              <div className="stc-sup-field">
                <label className="stc-sup-label" htmlFor="sup-req-msg">
                  Details
                </label>
                <textarea
                  id="sup-req-msg"
                  required
                  className="stc-sup-textarea"
                  value={reqMessage}
                  onChange={(e) => setReqMessage(e.target.value)}
                  placeholder="Share the customer name, state, or what you need help with..."
                />
              </div>

              <div className="stc-sup-field">
                <span className="stc-sup-label">Attachments (Optional)</span>
                <input
                  ref={reqFileRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    if (!e.target.files) return;
                    const next = await readFilesAsAttachments(
                      e.target.files,
                      reqAttachments,
                      onToast
                    );
                    setReqAttachments(next);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="stc-sup-dropzone"
                  onClick={() => reqFileRef.current?.click()}
                >
                  <Upload size={19} />
                  <strong style={{ fontSize: "13px" }}>Click to attach certificate PDFs or screenshots</strong>
                  <span style={{ fontSize: "12px", color: "#5b685c" }}>
                    PDF, PNG, JPG, or WebP · Up to 4 files (3 MB total)
                  </span>
                </button>

                {reqAttachments.length > 0 && (
                  <div className="stc-sup-pending-files" style={{ padding: "4px 0 0" }}>
                    {reqAttachments.map((att) => (
                      <span key={att.id} className="stc-sup-file-chip">
                        <Paperclip size={11} />
                        <span>
                          {att.fileName} ({formatSupportFileSize(att.sizeBytes)})
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${att.fileName}`}
                          onClick={() =>
                            setReqAttachments((prev) =>
                              prev.filter((item) => item.id !== att.id)
                            )
                          }
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="stc-sup-form-footer">
                <button
                  type="button"
                  className="stc-sup-btn-secondary"
                  onClick={() => setSection("tickets")}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="stc-sup-btn-primary"
                  disabled={reqBusy || !reqSubject.trim() || !reqMessage.trim()}
                >
                  <Send size={14} /> {reqBusy ? "Submitting…" : "Submit Request"}
                </button>
              </div>
            </form>
          )}

          {/* ================================================================
              VIEW 4: KNOWLEDGE BASE
              ================================================================ */}
          {section === "kb" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="stc-sup-section-head" style={{ flexWrap: "wrap" }}>
                <div>
                  <h1 className="stc-sup-h1">Knowledge Base</h1>
                  <p className="stc-sup-sub">
                    Browse state exemption rules, compliance guides, and quick answers.
                  </p>
                </div>
                <div style={{ position: "relative", minWidth: "240px", flex: "0 1 300px" }}>
                  <Search
                    size={15}
                    style={{
                      position: "absolute",
                      left: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "#5b685c",
                    }}
                  />
                  <input
                    type="text"
                    className="stc-sup-input"
                    style={{ paddingLeft: "36px", background: "#fafbf7" }}
                    value={kbQuery}
                    onChange={(e) => setKbQuery(e.target.value)}
                    placeholder="Search guides..."
                  />
                </div>
              </div>

              <div className="stc-sup-kb-grid">
                {filteredKbGuides.map((guide) => (
                  <Link
                    key={guide.href}
                    href={guide.href}
                    target="_blank"
                    className="stc-sup-kb-card"
                  >
                    <span className="stc-sup-pill prio-normal" style={{ alignSelf: "flex-start" }}>
                      {guide.tag}
                    </span>
                    <h3>
                      <span>{guide.title}</span>
                      <ExternalLink size={15} color="#465347" style={{ flexShrink: 0 }} />
                    </h3>
                    <p>{guide.desc}</p>
                  </Link>
                ))}
              </div>

              {!isReadOnlyViewer && (
                <div className="stc-sup-cta-banner">
                  <div className="stc-sup-cta-left">
                    <span className="stc-sup-cta-ico">
                      <MessageCircle size={18} />
                    </span>
                    <div>
                      <div className="stc-sup-cta-title">Didn&apos;t find what you needed?</div>
                      <div className="stc-sup-cta-sub">
                        Start a live chat or open a support ticket with our team.
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="stc-sup-btn-secondary"
                      onClick={() => setSection("live_chat")}
                    >
                      Start Live Chat
                    </button>
                    <button
                      type="button"
                      className="stc-sup-btn-primary"
                      onClick={() => setSection("submit")}
                    >
                      <Plus size={14} /> Submit a Request
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
