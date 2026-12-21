"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Building2,
  CheckCheck,
  Clock,
  Download,
  Eye,
  FileText,
  LogOut,
  Mail,
  MessageCircle,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  AdminSupportThreadItem,
  DEFAULT_QUICK_REPLIES,
  formatSupportClockTime,
  formatSupportFileSize,
  formatSupportRelativeTime,
  SupportAttachment,
  SupportChatMessage,
  type SupportAvailabilityState,
  SupportPriority,
  type SupportQuickReply,
  SupportStatus,
} from "@/lib/ecm/ecmSupportTypes";
import "@/components/ecm/EcmSupportCenterStyles.css";

function priorityLabel(p: SupportPriority): string {
  if (p === "urgent") return "Urgent";
  if (p === "high") return "High";
  if (p === "medium") return "Medium";
  return "Normal";
}

function statusLabel(s: SupportStatus): string {
  if (s === "resolved") return "Resolved";
  if (s === "pending") return "Pending";
  return "Open";
}

function playSupportChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(660, now);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.24);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880, now + 0.14);
    gain2.gain.setValueAtTime(0.0001, now + 0.14);
    gain2.gain.exponentialRampToValueAtTime(0.1, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.14);
    osc2.stop(now + 0.44);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context autoplay blocks until user interacts
  }
}

function readAdminFile(file: File): Promise<SupportAttachment | null> {
  return new Promise((resolve) => {
    if (file.size > 3 * 1024 * 1024) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl.startsWith("data:")) {
        resolve(null);
        return;
      }
      resolve({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name.slice(0, 120),
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        dataUrl,
      });
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

const IsolatedDeskComposer = React.memo(function IsolatedDeskComposer({
  userName,
  companyName,
  quickReplies,
  showQrManager,
  onToggleQrManager,
  onSend,
}: {
  userName: string;
  companyName: string;
  quickReplies: SupportQuickReply[];
  showQrManager: boolean;
  onToggleQrManager: () => void;
  onSend: (text: string, attachments: SupportAttachment[]) => void;
}) {
  const [replyText, setReplyText] = useState("");
  const [replyAttachments, setReplyAttachments] = useState<SupportAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const triggerSend = () => {
    const clean = replyText.trim();
    if (!clean && replyAttachments.length === 0) return;
    const atts = replyAttachments;
    setReplyText("");
    setReplyAttachments([]);
    onSend(clean, atts);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        triggerSend();
      }}
      className="stc-sup-reply-box"
    >
      <div className="stc-desk-qr-bar">
        <span className="stc-desk-qr-label">
          <Zap size={12} /> Quick Replies:
        </span>
        {quickReplies.slice(0, 6).map((qr) => (
          <button
            key={qr.id}
            type="button"
            className="stc-desk-qr-chip"
            onClick={() =>
              setReplyText((prev) => (prev.trim() ? `${prev}\n\n${qr.body}` : qr.body))
            }
          >
            {qr.title}
          </button>
        ))}
        <button
          type="button"
          className="stc-desk-qr-chip"
          style={{ borderStyle: "dashed" }}
          onClick={onToggleQrManager}
        >
          {showQrManager ? "Done" : "+ Manage"}
        </button>
      </div>

      {replyAttachments.length > 0 && (
        <div className="stc-sup-pending-files" style={{ paddingTop: 8 }}>
          {replyAttachments.map((att) => (
            <span key={att.id} className="stc-sup-file-chip">
              <Paperclip size={11} />
              <span>{att.fileName}</span>
              <button
                type="button"
                aria-label={`Remove ${att.fileName}`}
                onClick={() =>
                  setReplyAttachments((prev) => prev.filter((a) => a.id !== att.id))
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      <textarea
        className="stc-sup-reply-textarea"
        placeholder={`Reply live to ${userName} (${companyName})...`}
        value={replyText}
        onChange={(e) => setReplyText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            triggerSend();
          }
        }}
      />

      <div className="stc-sup-reply-bar">
        <div className="stc-sup-reply-tools">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              const files = e.target.files;
              if (!files) return;
              void (async () => {
                const loaded: SupportAttachment[] = [];
                for (const f of Array.from(files).slice(0, 4)) {
                  const att = await readAdminFile(f);
                  if (att) loaded.push(att);
                }
                if (loaded.length > 0) {
                  setReplyAttachments((prev) => [...prev, ...loaded].slice(0, 4));
                }
              })();
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="stc-sup-icon-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Attach PDF or image (up to 3 MB)"
          >
            <Paperclip size={16} />
          </button>
          <span className="stc-sup-enter-hint">Enter to send · Shift+Enter for new line</span>
        </div>

        <button
          type="submit"
          className="stc-sup-btn-primary"
          disabled={!replyText.trim() && replyAttachments.length === 0}
        >
          <Send size={14} />
          Send Live Reply
        </button>
      </div>
    </form>
  );
});

export interface SupportDeskOrgContext {
  id: string;
  companyName: string;
  replyToEmail: string;
  planLabel: string;
  subscriptionStatus: string;
  isComp?: boolean;
  healthScore?: number;
  healthBand?: "healthy" | "watch" | "at_risk";
  customerCount: number;
  maxCerts: number;
  customMaxCerts?: number | null;
  lastSignInAt: string | null;
}

export function AdminSupportDesk({
  onUnreadCountChange,
  onSignOut,
  founderEmail,
  extraToolbarButton,
  embeddedInFounderDesk,
  organizations,
  onOpenOrg,
  onViewAsCustomer,
}: {
  onUnreadCountChange?: (count: number) => void;
  onSignOut?: () => void;
  founderEmail?: string | null;
  extraToolbarButton?: React.ReactNode;
  embeddedInFounderDesk?: boolean;
  organizations?: SupportDeskOrgContext[];
  onOpenOrg?: (orgId: string) => void;
  onViewAsCustomer?: (orgId: string) => void;
}) {
  const [threads, setThreads] = useState<AdminSupportThreadItem[]>([]);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState<"all" | "live_chat" | "ticket" | "rated">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | SupportStatus>("all");
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedBulkKeys, setSelectedBulkKeys] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [updatingMeta, setUpdatingMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Online/Away status, sound alerts, quick replies, email sync indicator
  const [availability, setAvailability] = useState<SupportAvailabilityState>({
    isOnline: true,
    statusNote: "",
    updatedAt: "",
  });
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [quickReplies, setQuickReplies] = useState<SupportQuickReply[]>(DEFAULT_QUICK_REPLIES);
  const [showQrManager, setShowQrManager] = useState(false);
  const [newQrTitle, setNewQrTitle] = useState("");
  const [newQrBody, setNewQrBody] = useState("");
  const [savingQr, setSavingQr] = useState(false);
  const [inboundEmailConfigured, setInboundEmailConfigured] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const prevUnreadRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      window.localStorage.setItem("stc_desk_sound", soundEnabled ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("stc_desk_sound");
      if (saved === "0") setSoundEnabled(false);
    } catch {
      // ignore
    }
  }, []);

  const flashToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const fetchInbox = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/support-desk/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          if (!silent) setError(data?.error || "Could not load support inbox.");
          return;
        }
        setError(null);
        const list: AdminSupportThreadItem[] = Array.isArray(data.threads) ? data.threads : [];
        setThreads(list);
        setAvgRating(typeof data.avgRating === "number" ? data.avgRating : null);
        setReviewCount(typeof data.reviewCount === "number" ? data.reviewCount : 0);
        if (data.availability && typeof data.availability.isOnline === "boolean") {
          setAvailability(data.availability);
        }
        if (Array.isArray(data.quickReplies) && data.quickReplies.length > 0) {
          setQuickReplies(data.quickReplies);
        }
        setInboundEmailConfigured(Boolean(data.inboundEmailConfigured));

        const nextUnread = typeof data.unreadCount === "number" ? data.unreadCount : 0;
        onUnreadCountChange?.(nextUnread);

        // Trigger sound + optional browser notification when unread count climbs
        if (
          prevUnreadRef.current !== null &&
          nextUnread > prevUnreadRef.current &&
          soundEnabledRef.current
        ) {
          playSupportChime();
          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.visibilityState !== "visible"
          ) {
            const newest = list.find((t) => (t.unreadByAdmin || 0) > 0);
            new Notification("New SaaSTaxCalc support message", {
              body: newest
                ? `${newest.companyName}: ${newest.subject}`
                : "A customer just sent a message.",
            });
          }
        }
        prevUnreadRef.current = nextUnread;

        setSelectedKey((prev) => {
          if (prev && list.some((t) => `${t.orgId}:${t.ticketId}` === prev)) return prev;
          return list[0] ? `${list[0].orgId}:${list[0].ticketId}` : null;
        });
      } catch {
        if (!silent) setError("Could not reach the support server.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onUnreadCountChange]
  );

  // Live 2s sync with customer Support Center
  useEffect(() => {
    void fetchInbox(false);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchInbox(true);
      }
    }, 2000);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        void fetchInbox(true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [fetchInbox]);

  const counts = useMemo(() => {
    let liveChats = 0;
    let ticketCount = 0;
    let open = 0;
    let pending = 0;
    let resolved = 0;
    let rated = 0;
    let unread = 0;
    for (const t of threads) {
      if (t.kind === "live_chat") liveChats++;
      else ticketCount++;
      if (t.status === "resolved") resolved++;
      else if (t.status === "pending") pending++;
      else open++;
      if (typeof t.rating === "number" && t.rating >= 1) rated++;
      unread += t.unreadByAdmin || 0;
    }
    return { all: threads.length, liveChats, ticketCount, open, pending, resolved, rated, unread };
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (section === "live_chat" && t.kind !== "live_chat") return false;
      if (section === "ticket" && t.kind !== "ticket") return false;
      if (section === "rated" && !(typeof t.rating === "number" && t.rating >= 1)) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      const hay =
        `${t.ticketId} ${t.subject} ${t.topic} ${t.companyName} ${t.userEmail} ${t.userName} ${t.reviewComment || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [threads, section, statusFilter, search]);

  const selected = useMemo(() => {
    if (!selectedKey) return filteredThreads[0] || threads[0] || null;
    return (
      threads.find((t) => `${t.orgId}:${t.ticketId}` === selectedKey) ||
      filteredThreads[0] ||
      null
    );
  }, [threads, filteredThreads, selectedKey]);

  const selectedMsgCount = selected?.messages?.length || 0;
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedKey, selectedMsgCount]);

  const markRead = async (t: AdminSupportThreadItem) => {
    if (!t.unreadByAdmin) return;
    await fetch("/api/support-desk/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "mark_support_read",
        orgId: t.orgId,
        ticketId: t.ticketId,
      }),
    }).catch(() => {});
    void fetchInbox(true);
  };

  const handleToggleAvailability = async () => {
    if (togglingStatus) return;
    setTogglingStatus(true);
    const nextOnline = !availability.isOnline;
    try {
      const res = await fetch("/api/support-desk/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "set_availability",
          isOnline: nextOnline,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data.availability) {
        setAvailability(data.availability);
        flashToast(
          nextOnline
            ? "Status set to Online. Customers can see you are available."
            : "Status set to Away. Customers will be asked to leave a message."
        );
      }
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      playSupportChime();
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        void Notification.requestPermission().catch(() => {});
      }
      flashToast("Sound alerts turned on.");
    } else {
      flashToast("Sound alerts muted.");
    }
  };

  const handleAddQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newQrTitle.trim();
    const body = newQrBody.trim();
    if (!title || !body || savingQr) return;
    setSavingQr(true);
    try {
      const nextList: SupportQuickReply[] = [
        ...quickReplies,
        {
          id: `qr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title,
          body,
        },
      ];
      const res = await fetch("/api/support-desk/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "save_quick_replies", quickReplies: nextList }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && Array.isArray(data.quickReplies)) {
        setQuickReplies(data.quickReplies);
        setNewQrTitle("");
        setNewQrBody("");
        flashToast("Quick reply saved.");
      }
    } finally {
      setSavingQr(false);
    }
  };

  const handleDeleteQuickReply = async (id: string) => {
    if (savingQr) return;
    setSavingQr(true);
    try {
      const nextList = quickReplies.filter((item) => item.id !== id);
      const res = await fetch("/api/support-desk/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "save_quick_replies", quickReplies: nextList }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && Array.isArray(data.quickReplies)) {
        setQuickReplies(data.quickReplies);
        flashToast("Quick reply removed.");
      }
    } finally {
      setSavingQr(false);
    }
  };

  const handleSendReply = async (clean: string, atts: SupportAttachment[]) => {
    if (!selected) return;
    if (!clean && atts.length === 0) return;
    const targetOrgId = selected.orgId;
    const targetTicketId = selected.ticketId;
    const nowIso = new Date().toISOString();
    const optimisticMsg: SupportChatMessage = {
      id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: "support",
      senderName: "SaaSTaxCalc Support",
      text: clean || `Attached ${atts.map((a) => a.fileName).join(", ")}`,
      createdAt: nowIso,
    };
    setThreads((prev) =>
      prev.map((t) =>
        t.orgId === targetOrgId && t.ticketId === targetTicketId
          ? {
              ...t,
              status: "pending",
              unreadByAdmin: 0,
              updatedAt: nowIso,
              messages: [...t.messages, optimisticMsg],
            }
          : t
      )
    );
    try {
      const res = await fetch("/api/support-desk/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "reply_support",
          orgId: targetOrgId,
          ticketId: targetTicketId,
          message: clean,
          attachments: atts,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not send reply.");
        return;
      }
      if (data.thread) {
        setThreads((prev) =>
          prev.map((t) =>
            t.orgId === targetOrgId && t.ticketId === targetTicketId
              ? { ...t, ...data.thread }
              : t
          )
        );
      }
      flashToast(
        data.customerEmailed
          ? "Reply sent live and emailed to the customer."
          : "Reply sent live to the customer."
      );
    } catch {
      setError("Network error while sending reply.");
    }
  };

  const handleMetaUpdate = async (patch: { status?: SupportStatus; priority?: SupportPriority }) => {
    if (!selected || updatingMeta) return;
    setUpdatingMeta(true);
    try {
      const res = await fetch("/api/support-desk/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "update_support_status",
          orgId: selected.orgId,
          ticketId: selected.ticketId,
          ...patch,
        }),
      });
      if (res.ok) {
        await fetchInbox(true);
      }
    } finally {
      setUpdatingMeta(false);
    }
  };

  const aiAssisted = useMemo(() => {
    if (!selected) return false;
    return selected.messages.some(
      (m) => m.sender === "support" && m.senderName === "SaaSTaxCalc AI"
    );
  }, [selected]);

  const selectedOrgCtx = useMemo(() => {
    if (!selected || !organizations?.length) return null;
    return (
      organizations.find((o) => o.id === selected.orgId) ||
      organizations.find(
        (o) =>
          o.replyToEmail &&
          selected.userEmail &&
          o.replyToEmail.toLowerCase() === selected.userEmail.toLowerCase()
      ) ||
      null
    );
  }, [selected, organizations]);

  const toggleBulkKey = (key: string) => {
    setSelectedBulkKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleBulkSupport = async (bulkOp: "mark_resolved" | "mark_read") => {
    if (selectedBulkKeys.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const items = selectedBulkKeys
        .map((k) => {
          const idx = k.indexOf(":");
          if (idx <= 0) return null;
          return { orgId: k.slice(0, idx), ticketId: k.slice(idx + 1) };
        })
        .filter((x): x is { orgId: string; ticketId: string } => Boolean(x));
      const res = await fetch("/api/support-desk/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "bulk_support_action", bulkOp, items }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not complete bulk action.");
        return;
      }
      setSelectedBulkKeys([]);
      await fetchInbox(true);
      flashToast(
        typeof data.warning === "string" && data.warning.trim()
          ? data.warning.trim()
          : bulkOp === "mark_resolved"
          ? `Marked ${data.updatedCount || items.length} conversation(s) as resolved.`
          : `Marked ${data.updatedCount || items.length} conversation(s) as read.`
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const topTabs = (
    <nav className="stc-sup-top-nav" aria-label="Support inbox sections">
      <button
        type="button"
        className={`stc-sup-top-tab ${section === "all" ? "active" : ""}`}
        onClick={() => setSection("all")}
      >
        All ({counts.all})
      </button>
      <button
        type="button"
        className={`stc-sup-top-tab ${section === "live_chat" ? "active" : ""}`}
        onClick={() => setSection("live_chat")}
      >
        Live Chats ({counts.liveChats})
      </button>
      <button
        type="button"
        className={`stc-sup-top-tab ${section === "ticket" ? "active" : ""}`}
        onClick={() => setSection("ticket")}
      >
        Tickets ({counts.ticketCount})
      </button>
      <button
        type="button"
        className={`stc-sup-top-tab ${section === "rated" ? "active" : ""}`}
        onClick={() => setSection("rated")}
      >
        Reviews ({counts.rated})
      </button>
    </nav>
  );

  const deskControls = (
    <div className="stc-desk-controls">
      <button
        type="button"
        className={`stc-desk-status-btn ${availability.isOnline ? "" : "away"}`}
        disabled={togglingStatus}
        onClick={() => void handleToggleAvailability()}
        title="Switch what customers see in their Support Center"
      >
        <span
          className={`stc-sup-online-dot ${availability.isOnline ? "" : "offline"}`}
          aria-hidden="true"
        />
        {availability.isOnline ? "Online · Live" : "Away · Email"}
      </button>

      <button
        type="button"
        className={`stc-desk-tool-btn ${soundEnabled ? "active" : ""}`}
        onClick={handleToggleSound}
        title={soundEnabled ? "Mute new-message sound" : "Turn on new-message sound"}
      >
        {soundEnabled ? <Bell size={13} /> : <BellOff size={13} />}
        <span>{soundEnabled ? "Alerts On" : "Muted"}</span>
      </button>

      <button
        type="button"
        className="stc-desk-tool-btn"
        onClick={() => void fetchInbox(false)}
        title="Refresh conversations"
      >
        <RefreshCw size={13} />
        <span>Sync</span>
      </button>

      {extraToolbarButton}

      {onSignOut && (
        <button
          type="button"
          className="stc-desk-tool-btn"
          onClick={onSignOut}
          title="Sign out of Support Desk"
        >
          <LogOut size={13} />
          <span>Sign out</span>
        </button>
      )}
    </div>
  );

  return (
    <div className={embeddedInFounderDesk ? "stc-desk-embedded-shell" : "stc-sup-shell"}>
      {embeddedInFounderDesk ? (
        <div className="stc-desk-embedded-bar">
          {topTabs}
          {deskControls}
        </div>
      ) : (
        <header className="stc-sup-topbar">
          <div className="stc-sup-brand-wrap">
            <span className="stc-sup-brand">SaaSTaxCalc Support Desk</span>
            {founderEmail && (
              <span className="stc-sup-pill prio-normal" style={{ fontSize: 11 }}>
                {founderEmail}
              </span>
            )}
          </div>
          {topTabs}
          {deskControls}
        </header>
      )}

      <div className={embeddedInFounderDesk ? "" : "stc-sup-body"}>
        {/* Left Navigation & Queue Summary Sidebar (standalone mode only) */}
        {!embeddedInFounderDesk && (
        <aside className="stc-sup-sidebar">
          <div className="stc-sup-side-heading">Support Inbox</div>

          <nav className="stc-sup-side-nav">
            <button
              type="button"
              className={`stc-sup-nav-item ${section === "live_chat" ? "active" : ""}`}
              onClick={() => {
                setSection("live_chat");
                setMobileShowDetail(false);
              }}
            >
              <span className="stc-sup-nav-left">
                <MessageCircle size={17} className="stc-sup-nav-ico" />
                <span className="stc-sup-nav-text">
                  <span className="stc-sup-nav-label">Live Chats</span>
                  <span className="stc-sup-nav-sub">Real-time customer chats</span>
                </span>
              </span>
              <span className="stc-sup-nav-badge">{counts.liveChats}</span>
            </button>

            <button
              type="button"
              className={`stc-sup-nav-item ${section === "ticket" ? "active" : ""}`}
              onClick={() => {
                setSection("ticket");
                setMobileShowDetail(false);
              }}
            >
              <span className="stc-sup-nav-left">
                <Ticket size={17} className="stc-sup-nav-ico" />
                <span className="stc-sup-nav-text">
                  <span className="stc-sup-nav-label">Support Tickets</span>
                  <span className="stc-sup-nav-sub">Submitted requests</span>
                </span>
              </span>
              <span className="stc-sup-nav-badge">{counts.ticketCount}</span>
            </button>

            <button
              type="button"
              className={`stc-sup-nav-item ${section === "rated" ? "active" : ""}`}
              onClick={() => {
                setSection("rated");
                setMobileShowDetail(false);
              }}
            >
              <span className="stc-sup-nav-left">
                <Star size={17} className="stc-sup-nav-ico" />
                <span className="stc-sup-nav-text">
                  <span className="stc-sup-nav-label">Customer Reviews</span>
                  <span className="stc-sup-nav-sub">
                    {avgRating ? `${avgRating}/5 average` : "Post-chat ratings"}
                  </span>
                </span>
              </span>
              <span className="stc-sup-nav-badge">{counts.rated}</span>
            </button>

            <button
              type="button"
              className={`stc-sup-nav-item ${section === "all" ? "active" : ""}`}
              onClick={() => {
                setSection("all");
                setMobileShowDetail(false);
              }}
            >
              <span className="stc-sup-nav-left">
                <FileText size={17} className="stc-sup-nav-ico" />
                <span className="stc-sup-nav-text">
                  <span className="stc-sup-nav-label">All Conversations</span>
                  <span className="stc-sup-nav-sub">Chats &amp; tickets together</span>
                </span>
              </span>
              <span className="stc-sup-nav-badge">{counts.all}</span>
            </button>
          </nav>

          {/* Queue Summary & Email Sync Status */}
          <div className="stc-desk-summary-card">
            <div className="stc-desk-summary-title">
              <span>Queue Summary</span>
              {counts.unread > 0 && (
                <span className="stc-desk-unread-badge">{counts.unread} unread</span>
              )}
            </div>
            <div className="stc-desk-summary-row">
              <span>Open</span>
              <strong style={{ color: "#1c5c39" }}>{counts.open}</strong>
            </div>
            <div className="stc-desk-summary-row">
              <span>Pending</span>
              <strong style={{ color: "#465347" }}>{counts.pending}</strong>
            </div>
            <div className="stc-desk-summary-row">
              <span>Resolved</span>
              <strong style={{ color: "#175231" }}>{counts.resolved}</strong>
            </div>
            <div className="stc-desk-summary-divider" />
            <div className="stc-desk-summary-row">
              <span>Average Rating</span>
              <strong
                style={{
                  color: "#8a5612",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <Star size={12} fill="#c96b4b" color="#c96b4b" />
                {avgRating ? `${avgRating}/5 (${reviewCount})` : "No ratings yet"}
              </strong>
            </div>
            <div className="stc-desk-summary-divider" />
            <div className="stc-desk-summary-row" style={{ fontSize: 11.5 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Mail size={12} /> Email Reply Sync
              </span>
              <strong style={{ color: inboundEmailConfigured ? "#1c5c39" : "#8a5612" }}>
                {inboundEmailConfigured ? "Ready" : "Needs key"}
              </strong>
            </div>
          </div>
        </aside>
        )}

        {/* Main Split Inbox */}
        <main
          className={embeddedInFounderDesk ? "" : "stc-sup-main"}
          style={embeddedInFounderDesk ? { display: "flex", flexDirection: "column", gap: 12 } : undefined}
        >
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

          {toastMsg && (
            <div
              style={{
                padding: "9px 14px",
                borderRadius: 10,
                background: "#edf2e6",
                border: "1px solid #c5cfb8",
                color: "#17231d",
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {toastMsg}
            </div>
          )}

          {selectedBulkKeys.length > 0 && (
            <div className="stc-adm-bulk-bar">
              <span className="stc-adm-bulk-count">
                {selectedBulkKeys.length} conversation{selectedBulkKeys.length === 1 ? "" : "s"} selected
              </span>
              <div className="stc-adm-bulk-actions">
                <button
                  type="button"
                  disabled={bulkBusy}
                  className="stc-adm-bulk-btn accent"
                  onClick={() => void handleBulkSupport("mark_resolved")}
                >
                  Mark Resolved
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  className="stc-adm-bulk-btn"
                  onClick={() => void handleBulkSupport("mark_read")}
                >
                  Mark Read
                </button>
                <button
                  type="button"
                  className="stc-adm-bulk-btn"
                  onClick={() => setSelectedBulkKeys([])}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div
            className={`${embeddedInFounderDesk ? "stc-desk-3col" : "stc-sup-tickets-split"} ${
              mobileShowDetail ? "stc-desk-split-mobile-detail" : "stc-desk-split-mobile-list"
            }`}
          >
            {/* Left Thread List */}
            <section className="stc-sup-tickets-col">
              <div style={{ position: "relative" }}>
                <Search
                  size={15}
                  style={{
                    position: "absolute",
                    left: 12,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#5b685c",
                  }}
                />
                <input
                  type="text"
                  className="stc-sup-input"
                  style={{ paddingLeft: 36, background: "#fafbf7" }}
                  placeholder="Search company, email, topic, or ticket #..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="stc-sup-filter-row" role="tablist" aria-label="Filter by status">
                {(
                  [
                    { id: "all", label: `All (${counts.all})` },
                    { id: "open", label: `Open (${counts.open})` },
                    { id: "pending", label: `Pending (${counts.pending})` },
                    { id: "resolved", label: `Resolved (${counts.resolved})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === f.id}
                    className={`stc-sup-filter-pill ${statusFilter === f.id ? "active" : ""}`}
                    onClick={() => setStatusFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {loading && threads.length === 0 ? (
                <div className="stc-sup-card stc-sup-empty">Loading live conversations…</div>
              ) : filteredThreads.length === 0 ? (
                <div className="stc-sup-card stc-sup-empty">
                  <Ticket size={24} color="#7c897d" />
                  <div>No customer chats or tickets match this filter yet.</div>
                </div>
              ) : (
                <div className="stc-sup-ticket-list">
                  {filteredThreads.map((t) => {
                    const key = `${t.orgId}:${t.ticketId}`;
                    const isSelected =
                      selected && `${selected.orgId}:${selected.ticketId}` === key;
                    const isChecked = selectedBulkKeys.includes(key);
                    const lastMsg = t.messages[t.messages.length - 1]?.text || t.topic;
                    return (
                      <div
                        key={key}
                        role="button"
                        tabIndex={0}
                        className={`stc-sup-ticket-card ${isSelected ? "active" : ""}`}
                        onClick={() => {
                          setSelectedKey(key);
                          setMobileShowDetail(true);
                          void markRead(t);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedKey(key);
                            setMobileShowDetail(true);
                            void markRead(t);
                          }
                        }}
                      >
                        <div className="stc-sup-ticket-card-left">
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            <input
                              type="checkbox"
                              className="stc-adm-check"
                              aria-label={`Select ${t.subject}`}
                              checked={isChecked}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleBulkKey(key)}
                            />
                            <span className="stc-sup-ticket-id">
                              {t.kind === "live_chat" ? "Live Chat" : t.ticketId}
                            </span>
                            <span className="stc-sup-ticket-id">·</span>
                            <span
                              className="stc-sup-ticket-id"
                              style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                maxWidth: 160,
                              }}
                            >
                              {t.companyName}
                            </span>
                            {(t.unreadByAdmin || 0) > 0 && (
                              <span className="stc-desk-unread-badge">
                                {t.unreadByAdmin} new
                              </span>
                            )}
                          </div>
                          <span className="stc-sup-ticket-title">{t.subject}</span>
                          <span className="stc-sup-ticket-preview">{lastMsg}</span>
                          <span className="stc-sup-ticket-time">
                            <Clock size={12} />
                            <span>{formatSupportRelativeTime(t.updatedAt)}</span>
                            {typeof t.rating === "number" && t.rating >= 1 && (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 3,
                                  color: "#8a5612",
                                  fontWeight: 700,
                                  marginLeft: 6,
                                }}
                              >
                                <Star size={11} fill="#c96b4b" color="#c96b4b" />
                                {t.rating}/5
                              </span>
                            )}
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
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right Conversation Detail & Live Reply */}
            <section className="stc-sup-card stc-sup-detail-card stc-desk-detail-pane">
              {selected ? (
                <>
                  <div className="stc-sup-detail-topbar">
                    <button
                      type="button"
                      className="stc-sup-back-link stc-desk-mobile-back"
                      onClick={() => setMobileShowDetail(false)}
                    >
                      <ArrowLeft size={14} /> Back to Inbox
                    </button>

                    <div
                      style={{
                        display: "flex",
                        gap: 6,
                        flexWrap: "wrap",
                        alignItems: "center",
                        marginLeft: "auto",
                      }}
                    >
                      <select
                        aria-label="Ticket priority"
                        value={selected.priority}
                        disabled={updatingMeta}
                        onChange={(e) =>
                          void handleMetaUpdate({
                            priority: e.target.value as SupportPriority,
                          })
                        }
                        className="stc-sup-select"
                        style={{
                          width: "auto",
                          padding: "5px 10px",
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        <option value="normal">Priority: Normal</option>
                        <option value="medium">Priority: Medium</option>
                        <option value="high">Priority: High</option>
                        <option value="urgent">Priority: Urgent</option>
                      </select>

                      {(["open", "pending", "resolved"] as SupportStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={updatingMeta}
                          onClick={() => void handleMetaUpdate({ status: st })}
                          className={`stc-sup-filter-pill ${selected.status === st ? "active" : ""}`}
                          style={{ padding: "5px 10px", fontSize: 12 }}
                        >
                          {statusLabel(st)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="stc-sup-detail-head">
                    <h2 className="stc-sup-detail-title">
                      {selected.ticketId} &nbsp;{selected.subject}
                    </h2>
                    <span className="stc-sup-pill prio-normal">{selected.topic}</span>
                  </div>

                  <div className="stc-sup-detail-meta">
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontWeight: 700,
                        color: "#111a16",
                      }}
                    >
                      <Building2 size={13} />
                      {selected.companyName}
                    </span>
                    <span>{selected.userEmail}</span>
                    {selected.planTier && (
                      <span className="stc-sup-pill prio-normal">
                        {selected.planTier === "firm"
                          ? "CPA / Firm"
                          : selected.planTier === "growth"
                          ? "Growth"
                          : selected.planTier === "public"
                          ? "Website Visitor"
                          : "Starter"}
                      </span>
                    )}
                    {aiAssisted && (
                      <span
                        className="stc-sup-pill status-pending"
                        style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        <Sparkles size={11} /> AI greeted · Reply to take over
                      </span>
                    )}
                  </div>

                  {/* Customer Rating Banner */}
                  {typeof selected.rating === "number" && selected.rating >= 1 && (
                    <div className="stc-desk-review-banner">
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                        <span style={{ display: "inline-flex", gap: 2 }}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              size={14}
                              fill={n <= (selected.rating || 0) ? "#c96b4b" : "none"}
                              color={n <= (selected.rating || 0) ? "#c96b4b" : "#b7c2b0"}
                            />
                          ))}
                        </span>
                        <strong>Rated {selected.rating}/5</strong>
                        {selected.reviewComment && (
                          <span>— &ldquo;{selected.reviewComment}&rdquo;</span>
                        )}
                      </div>
                      {selected.reviewedAt && (
                        <span style={{ fontSize: 11.5 }}>
                          {formatSupportRelativeTime(selected.reviewedAt)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Message Feed */}
                  <div className="stc-sup-thread-feed">
                    {selected.messages.map((msg) => {
                      if (msg.sender === "system") {
                        return (
                          <div key={msg.id} className="stc-sup-entry is-system">
                            <span className="stc-sup-system-pill">{msg.text}</span>
                          </div>
                        );
                      }
                      const isSupport = msg.sender === "support";
                      return (
                        <div key={msg.id} className="stc-sup-entry">
                          <span className={`stc-sup-avatar ${isSupport ? "" : "is-user"}`}>
                            {isSupport
                              ? "S"
                              : (selected.userName || "C").charAt(0).toUpperCase()}
                          </span>
                          <div className="stc-sup-entry-body">
                            <div className="stc-sup-entry-head">
                              <span className="stc-sup-entry-author">
                                {isSupport
                                  ? msg.senderName || "SaaSTaxCalc Support"
                                  : selected.userName || selected.userEmail}
                              </span>
                              <span className="stc-sup-entry-time">
                                {formatSupportClockTime(msg.createdAt)} ·{" "}
                                {formatSupportRelativeTime(msg.createdAt)}
                              </span>
                              {isSupport && <CheckCheck size={13} color="#1e8e4e" />}
                            </div>
                            {msg.text && (
                              <div
                                className={`stc-sup-entry-bubble ${isSupport ? "is-support" : ""}`}
                              >
                                {msg.text}
                                {msg.imageDataUrl && (
                                  <div style={{ marginTop: 8 }}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={msg.imageDataUrl}
                                      alt={msg.fileName || "Customer attachment"}
                                      className="stc-sup-inline-img"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                            {msg.attachments &&
                              msg.attachments.map((att) =>
                                att.dataUrl ? (
                                  <a
                                    key={att.id}
                                    href={att.dataUrl}
                                    download={att.fileName}
                                    target={att.dataUrl.startsWith("http") ? "_blank" : undefined}
                                    rel={
                                      att.dataUrl.startsWith("http")
                                        ? "noopener noreferrer"
                                        : undefined
                                    }
                                    className="stc-sup-attachment-card"
                                  >
                                    <div className="stc-sup-attachment-left">
                                      <span className="stc-sup-attachment-ico">
                                        <FileText size={16} />
                                      </span>
                                      <div style={{ minWidth: 0 }}>
                                        <div className="stc-sup-attachment-name">
                                          {att.fileName}
                                        </div>
                                        <div className="stc-sup-attachment-size">
                                          {formatSupportFileSize(att.sizeBytes)}
                                        </div>
                                      </div>
                                    </div>
                                    <Download size={15} color="#465347" />
                                  </a>
                                ) : (
                                  <div
                                    key={att.id}
                                    className="stc-sup-attachment-card"
                                    style={{ opacity: 0.72 }}
                                  >
                                    <div className="stc-sup-attachment-left">
                                      <span className="stc-sup-attachment-ico">
                                        <FileText size={16} />
                                      </span>
                                      <div style={{ minWidth: 0 }}>
                                        <div className="stc-sup-attachment-name">
                                          {att.fileName}
                                        </div>
                                        <div className="stc-sup-attachment-size">
                                          {formatSupportFileSize(att.sizeBytes) || "File saved"}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )
                              )}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={endRef} />
                  </div>

                  {/* Optional Quick-Reply Manager Drawer */}
                  {showQrManager && (
                    <div className="stc-desk-qr-manager">
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <strong style={{ fontSize: 13, color: "#111a16" }}>
                          Saved Quick Replies
                        </strong>
                        <button
                          type="button"
                          className="stc-sup-icon-btn"
                          aria-label="Close quick replies"
                          onClick={() => setShowQrManager(false)}
                        >
                          <X size={15} />
                        </button>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 170, overflowY: "auto" }}>
                        {quickReplies.map((qr) => (
                          <div key={qr.id} className="stc-desk-qr-item">
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111a16" }}>
                                {qr.title}
                              </div>
                              <div style={{ fontSize: 12, color: "#5b685c", marginTop: 2 }}>
                                {qr.body}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="stc-sup-icon-btn"
                              disabled={savingQr}
                              aria-label={`Remove ${qr.title}`}
                              onClick={() => void handleDeleteQuickReply(qr.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={handleAddQuickReply}
                        style={{ display: "flex", flexDirection: "column", gap: 7 }}
                      >
                        <input
                          type="text"
                          className="stc-sup-input"
                          style={{ padding: "7px 10px", fontSize: 12.5, background: "#fafbf7" }}
                          placeholder="Short label (e.g., Colorado Form Help)"
                          value={newQrTitle}
                          onChange={(e) => setNewQrTitle(e.target.value)}
                        />
                        <textarea
                          className="stc-sup-input"
                          style={{
                            padding: "7px 10px",
                            fontSize: 12.5,
                            minHeight: 54,
                            background: "#fafbf7",
                          }}
                          placeholder="Full reply message to insert with one click..."
                          value={newQrBody}
                          onChange={(e) => setNewQrBody(e.target.value)}
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="submit"
                            className="stc-sup-btn-primary"
                            style={{ padding: "6px 12px", fontSize: 12 }}
                            disabled={savingQr || !newQrTitle.trim() || !newQrBody.trim()}
                          >
                            <Plus size={13} /> {savingQr ? "Saving…" : "Save Quick Reply"}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* Live Reply Composer with Quick Replies */}
                  <IsolatedDeskComposer
                    userName={selected.userName}
                    companyName={selected.companyName}
                    quickReplies={quickReplies}
                    showQrManager={showQrManager}
                    onToggleQrManager={() => setShowQrManager((prev) => !prev)}
                    onSend={(text, atts) => void handleSendReply(text, atts)}
                  />
                </>
              ) : (
                <div className="stc-sup-empty" style={{ margin: "auto" }}>
                  <MessageCircle size={28} color="#7c897d" />
                  <strong>Select a conversation to reply live</strong>
                  <span>Customer chats, tickets, and website inquiries appear here automatically.</span>
                </div>
              )}
            </section>

            {/* Right Customer 360 Context Panel (Embedded Founder Desk Mode) */}
            {embeddedInFounderDesk && (
              <aside className="stc-desk-context-card">
                <div style={{ fontWeight: 800, fontSize: 13, color: "#111a16" }}>
                  Customer Context
                </div>

                {selectedOrgCtx ? (
                  <>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 14.5, color: "#111a16" }}>
                        {selectedOrgCtx.companyName}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#5b685c", marginTop: 2 }}>
                        {selectedOrgCtx.replyToEmail}
                      </div>
                    </div>

                    <div className="stc-desk-context-row">
                      <span>Plan</span>
                      <strong style={{ color: "#111a16" }}>{selectedOrgCtx.planLabel}</strong>
                    </div>
                    <div className="stc-desk-context-row">
                      <span>Status</span>
                      <strong style={{ color: "#175c34" }}>
                        {selectedOrgCtx.subscriptionStatus}
                        {selectedOrgCtx.isComp ? " (Comp)" : ""}
                      </strong>
                    </div>
                    {typeof selectedOrgCtx.healthScore === "number" && (
                      <div className="stc-desk-context-row">
                        <span>Health Score</span>
                        <strong
                          style={{
                            color:
                              selectedOrgCtx.healthBand === "at_risk"
                                ? "#9a291a"
                                : selectedOrgCtx.healthBand === "watch"
                                ? "#825210"
                                : "#175c34",
                          }}
                        >
                          {selectedOrgCtx.healthScore}/100
                        </strong>
                      </div>
                    )}
                    <div className="stc-desk-context-row">
                      <span>Cert Usage</span>
                      <strong style={{ color: "#111a16" }}>
                        {selectedOrgCtx.customerCount}/
                        {!selectedOrgCtx.customMaxCerts && selectedOrgCtx.maxCerts >= 999999
                          ? "∞"
                          : selectedOrgCtx.maxCerts.toLocaleString()}
                      </strong>
                    </div>
                    <div className="stc-desk-context-row">
                      <span>Last Sign-In</span>
                      <strong style={{ color: "#111a16" }}>
                        {selectedOrgCtx.lastSignInAt
                          ? formatSupportRelativeTime(selectedOrgCtx.lastSignInAt)
                          : "—"}
                      </strong>
                    </div>

                    {onOpenOrg && (
                      <button
                        type="button"
                        className="stc-adm-btn-primary"
                        style={{ width: "100%", marginTop: 4 }}
                        onClick={() => onOpenOrg(selectedOrgCtx.id)}
                      >
                        Open Full Company Page →
                      </button>
                    )}
                    {onViewAsCustomer && (
                      <button
                        type="button"
                        className="stc-adm-btn-secondary"
                        style={{ width: "100%" }}
                        onClick={() => onViewAsCustomer(selectedOrgCtx.id)}
                      >
                        <Eye size={13} /> View as Customer (Read-Only)
                      </button>
                    )}
                  </>
                ) : selected ? (
                  <div style={{ fontSize: 12, color: "#5b685c", lineHeight: 1.5 }}>
                    <strong style={{ color: "#111a16", display: "block", marginBottom: 4 }}>
                      {selected.companyName}
                    </strong>
                    {selected.userEmail} · Website visitor or trial inquiry not yet linked to a
                    saved company.
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: "#5b685c", lineHeight: 1.5 }}>
                    Select any chat or ticket to see the customer&apos;s plan, health score, and
                    certificate usage right here.
                  </div>
                )}

                <div style={{ borderTop: "1px solid #e3e8db", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontWeight: 800, fontSize: 12, color: "#17231d" }}>
                    Queue Summary
                  </div>
                  <div className="stc-desk-context-row">
                    <span>Open</span>
                    <strong style={{ color: "#1c5c39" }}>{counts.open}</strong>
                  </div>
                  <div className="stc-desk-context-row">
                    <span>Pending</span>
                    <strong>{counts.pending}</strong>
                  </div>
                  <div className="stc-desk-context-row">
                    <span>Resolved</span>
                    <strong style={{ color: "#175231" }}>{counts.resolved}</strong>
                  </div>
                  <div className="stc-desk-context-row">
                    <span>Avg Rating</span>
                    <strong style={{ color: "#8a5612" }}>
                      {avgRating ? `${avgRating}/5 (${reviewCount})` : "No ratings yet"}
                    </strong>
                  </div>
                  <div className="stc-desk-context-row">
                    <span>Email Reply Sync</span>
                    <strong style={{ color: inboundEmailConfigured ? "#1c5c39" : "#8a5612" }}>
                      {inboundEmailConfigured ? "Ready" : "Needs key"}
                    </strong>
                  </div>
                </div>
              </aside>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
