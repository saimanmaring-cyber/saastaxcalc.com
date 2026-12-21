"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import {
  Check,
  Compass,
  Copy,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  MascotAgentAction,
  MascotChatActionChip,
  MascotChatMessage,
  MascotWorkspaceSummary,
} from "@/lib/ecm/ecmMascotTypes";

export type { MascotAgentAction, MascotChatActionChip, MascotChatMessage, MascotWorkspaceSummary };

export type MascotMood =
  | "idle"
  | "wink"
  | "happy"
  | "thinking"
  | "working"
  | "celebrate"
  | "alert"
  | "sleepy"
  | "guiding"
  | "scared"
  | "dizzy";

const MAX_CHAT_CHARS = 2000;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const DRAG_QUIPS = [
  "Where are you taking me?!",
  "Whoa, hold on! Watch the crown!",
  "Easy there—I’ve got 50 states of tax rules in here!",
  "Wait… are we moving to Delaware?!",
  "Put me down! I’m afraid of heights!",
  "Hey! My resale certificates are flying everywhere!",
  "Not so fast—I didn’t buckle my seatbelt!",
  "Whoa! Are you filing me in another corner?!",
];

const DROP_QUIPS = [
  "Phew… safe landing! I’ll stay right here.",
  "Okay, okay—nice view from this spot!",
  "My heart is still racing… need help with a cert?",
  "Alright, settled in! What are we auditing next?",
  "Finally, solid ground! Tap me anytime.",
  "Crown’s still straight. We’re good!",
];

const DIZZY_QUIPS = [
  "Whoa… 4 birds… I’m seeing double!",
  "Ugh, my head is spinning… easy on the audits!",
  "Make the room stop spinning… I feel queasy!",
  "Too much turbulence! Give me 3 seconds to recover…",
  "Oof… I think I just forgot California’s tax rate…",
  "Bleh… headache incoming! No more rollercoasters!",
];

export interface MascotNudge {
  text: string;
  action?: MascotAgentAction;
  actionLabel?: string;
}

export interface TryModeGuideConfig {
  active: boolean;
  stepNumber: number;
  totalSteps: number;
  targetAttr: string | null;
  badge?: string;
  title: string;
  instruction: string;
  mood?: MascotMood;
  ctaLabel?: string;
  onCtaClick?: () => void;
  onDismissGuide?: () => void;
  onMascotTapWhenIdle?: () => void;
  showFunnelPulse?: boolean;
  guideHidden?: boolean;
  idleChipLabel?: string;
  mobileDock?: "top" | "bottom" | "auto";
  voiceMuted?: boolean;
  onToggleVoiceMute?: () => void;
}

export interface MascotGuideProps {
  activeView: string;
  onNavigateView: (view: string) => void;
  onOpenSettingsTab?: (tab: "overview" | "general" | "branding" | "billing" | "team" | "contact") => void;
  onExecuteAgentAction?: (action: MascotAgentAction) => Promise<string | void> | string | void;
  workspaceSummary?: MascotWorkspaceSummary;
  tryMode?: TryModeGuideConfig;
}

interface GuideAction {
  view?: string;
  settingsTab?: "overview" | "general" | "branding" | "billing" | "team" | "contact";
  selector?: string;
  title?: string;
}

interface TourStep {
  action: GuideAction;
  text: string;
}

const GETTING_STARTED_TOUR: TourStep[] = [
  {
    action: { view: "dashboard", selector: ".ecm-ov-qa-tile:first-child", title: "Step 1 · Add Customer" },
    text: "Start by adding a tax-exempt buyer (or importing a list) to generate their 1-click upload link.",
  },
  {
    action: { view: "certificates", selector: ".ecm2-nav-btn.active", title: "Step 2 · Review Certificates" },
    text: "When buyers upload or e-sign a form, open Certificates to inspect the PDF side-by-side and approve it.",
  },
  {
    action: { view: "alerts", selector: ".ecm2-nav-btn.active", title: "Step 3 · Reminders" },
    text: "Use Alerts & Reminders to send or schedule follow-ups, or click Auto to configure automatic renewal reminders.",
  },
];

const AUDIT_PREP_TOUR: TourStep[] = [
  {
    action: { view: "compliance", selector: ".ecm2-nav-btn.active", title: "Step 1 · Nexus States" },
    text: "Pick the states where you collect sales tax so alerts focus only on real audit exposure.",
  },
  {
    action: { view: "alerts", selector: ".ecm2-nav-btn.active", title: "Step 2 · Chase Missing Certs" },
    text: "Check who needs a reminder to follow up on missing or expiring certificates before an audit.",
  },
  {
    action: { view: "reports", selector: ".ecm2-nav-btn.active", title: "Step 3 · Export Audit ZIP" },
    text: "Download your state-sorted Audit ZIP with every PDF and your master index spreadsheet.",
  },
];

const DEFAULT_WELCOME_MSG: MascotChatMessage = {
  id: "welcome",
  role: "assistant",
  content: "Hi! Ask me about exemption certificates, state resale forms, reminders, or upload a certificate PDF/image to scan it.",
};

const INTERNAL_PATH_VIEW_MAP: Record<string, string> = {
  "/": "dashboard",
  "/dashboard": "dashboard",
  "/customers": "customers",
  "/certificates": "certificates",
  "/forms-library": "forms",
  "/forms": "forms",
  "/compliance": "compliance",
  "/reports": "reports",
  "/alerts": "alerts",
  "/audit-trail": "audit",
  "/audit": "audit",
  "/settings": "settings",
};

function useIsMobileView(): boolean {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isMobile;
}

export function emitMascotEvent(mood: MascotMood, durationMs = 2400, nudge?: MascotNudge) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("ecm:mascot", { detail: { mood, durationMs, nudge } }));
}

export function EcmMascotGuide({
  activeView,
  onNavigateView,
  onOpenSettingsTab,
  onExecuteAgentAction,
  workspaceSummary,
  tryMode,
}: MascotGuideProps) {
  const isTryActive = Boolean(tryMode?.active);
  const isMobileView = useIsMobileView();
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1280, h: 800 });
  useEffect(() => {
    const syncViewport = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  const [mood, setMood] = useState<MascotMood>("idle");
  const [isBlinking, setIsBlinking] = useState(false);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [idlePillCollapsed, setIdlePillCollapsed] = useState(false);

  // Roaming / pointing / multi-step tour / proactive nudge state
  const [guidePos, setGuidePos] = useState<{ x: number; y: number } | null>(null);
  const [handSide, setHandSide] = useState<"left" | "right">("left");
  const [activeGuideTip, setActiveGuideTip] = useState<{ title?: string; text: string } | null>(null);
  const [tourSteps, setTourSteps] = useState<TourStep[] | null>(null);
  const [tourIndex, setTourIndex] = useState(0);
  const [nudge, setNudge] = useState<MascotNudge | null>(null);

  // Dynamic viewport-aware target tracking for /try guided sandbox
  const [tryTargetRect, setTryTargetRect] = useState<{
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  } | null>(null);
  const tryHighlightElRef = useRef<HTMLElement | null>(null);
  const tryScrolledTargetRef = useRef<string | null>(null);

  const clearTryHighlight = useCallback(() => {
    if (tryHighlightElRef.current) {
      tryHighlightElRef.current.style.outline = "";
      tryHighlightElRef.current.style.outlineOffset = "";
      tryHighlightElRef.current.style.boxShadow = "";
      tryHighlightElRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isTryActive || tryMode?.guideHidden || !tryMode?.targetAttr) {
      clearTryHighlight();
      setTryTargetRect(null);
      tryScrolledTargetRef.current = null;
      return;
    }
    const attr = tryMode.targetAttr;
    let rafId = 0;
    let resizeObserver: ResizeObserver | null = null;

    const findVisibleTarget = (): HTMLElement | null => {
      const nodes = Array.from(document.querySelectorAll(`[data-try-target="${attr}"]`)) as HTMLElement[];
      for (const node of nodes) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return node;
      }
      return null;
    };

    const measure = () => {
      rafId = 0;
      const target = findVisibleTarget();
      if (!target) {
        clearTryHighlight();
        setTryTargetRect(null);
        return;
      }
      if (tryHighlightElRef.current && tryHighlightElRef.current !== target) {
        clearTryHighlight();
      }
      if (tryHighlightElRef.current !== target) {
        target.style.outline = "2.5px solid #1e6b45";
        target.style.outlineOffset = "3px";
        target.style.boxShadow = "0 0 0 6px rgba(30, 107, 69, 0.22)";
        tryHighlightElRef.current = target;
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver.observe(target);
          resizeObserver.observe(document.body);
        }
      }
      const r = target.getBoundingClientRect();
      if (tryScrolledTargetRef.current !== attr) {
        tryScrolledTargetRef.current = attr;
        if (r.top < 56 || r.bottom > window.innerHeight - 56) {
          target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        }
      }
      setTryTargetRect({
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      });
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(scheduleMeasure);
      resizeObserver.observe(document.body);
    }
    const mutationObserver = new MutationObserver(scheduleMeasure);
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class", "data-try-target", "disabled"],
    });

    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("scroll", scheduleMeasure, true);

    scheduleMeasure();
    const t1 = window.setTimeout(scheduleMeasure, 80);
    const t2 = window.setTimeout(scheduleMeasure, 260);
    const t3 = window.setTimeout(scheduleMeasure, 520);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, true);
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      clearTryHighlight();
    };
  }, [clearTryHighlight, isTryActive, tryMode?.guideHidden, tryMode?.targetAttr, activeView]);


  const chatStorageKey = `ecm_mascot_chat_v2_${workspaceSummary?.orgId || "default"}`;
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<MascotChatMessage[]>([DEFAULT_WELCOME_MSG]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    msgId: string;
    chipIdx: number;
    chip: MascotChatActionChip;
  } | null>(null);
  const [executedChips, setExecutedChips] = useState<Record<string, string>>({});
  const [isDragFileOver, setIsDragFileOver] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const loadedStorageKeyRef = useRef<string | null>(null);

  // Hydrate saved session chat history per workspace
  useEffect(() => {
    if (loadedStorageKeyRef.current === chatStorageKey) return;
    loadedStorageKeyRef.current = chatStorageKey;
    try {
      const raw = sessionStorage.getItem(chatStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setChatMessages(parsed.slice(-30));
          return;
        }
      }
    } catch {
      // Ignore storage parse errors
    }
    setChatMessages([DEFAULT_WELCOME_MSG]);
  }, [chatStorageKey]);

  // Persist chat history per workspace session
  useEffect(() => {
    try {
      sessionStorage.setItem(chatStorageKey, JSON.stringify(chatMessages.slice(-30)));
    } catch {
      // Ignore quota errors
    }
  }, [chatMessages, chatStorageKey]);

  useEffect(() => {
    if (!chatOpen) return;
    chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
  }, [chatMessages, chatOpen, chatSending, pendingConfirm]);

  // Close chat on Escape key
  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setChatOpen(false);
        setPendingConfirm(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chatOpen]);

  // Free viewport dragging + playful scared/dizzy micro-interactions
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTilt, setDragTilt] = useState(0);
  const [isDizzy, setIsDizzy] = useState(false);
  const [motionBubble, setMotionBubble] = useState<{
    text: string;
    tone: "scared" | "dizzy" | "drop";
    key: number;
  } | null>(null);

  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const shakeRef = useRef<{
    lastX: number;
    lastY: number;
    lastDirX: number;
    lastDirY: number;
    reversals: number[];
    triggeredAt: number;
  }>({ lastX: 0, lastY: 0, lastDirX: 0, lastDirY: 0, reversals: [], triggeredAt: 0 });
  const lastQuipIdxRef = useRef<{ drag: number; drop: number; dizzy: number }>({
    drag: -1,
    drop: -1,
    dizzy: -1,
  });
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dizzyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);

  const pickFreshQuip = useCallback((kind: "drag" | "drop" | "dizzy") => {
    const pool = kind === "drag" ? DRAG_QUIPS : kind === "drop" ? DROP_QUIPS : DIZZY_QUIPS;
    const prev = lastQuipIdxRef.current[kind];
    let next = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && next === prev) {
      next = (next + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    lastQuipIdxRef.current[kind] = next;
    return pool[next];
  }, []);

  const mascotRef = useRef<HTMLDivElement | null>(null);
  const moodTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nudgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightElRef = useRef<HTMLElement | null>(null);

  const clearHighlight = useCallback(() => {
    if (highlightElRef.current) {
      highlightElRef.current.style.outline = "";
      highlightElRef.current.style.outlineOffset = "";
      highlightElRef.current.style.boxShadow = "";
      highlightElRef.current = null;
    }
  }, []);

  const returnHome = useCallback(() => {
    clearHighlight();
    setGuidePos(null);
    setActiveGuideTip(null);
    setTourSteps(null);
    setTourIndex(0);
    setMood("idle");
  }, [clearHighlight]);

  // 1. Cursor-following eyes
  useEffect(() => {
    let rafId = 0;
    const handleMouseMove = (e: MouseEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = mascotRef.current;
        if (el) {
          const rect = el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const maxMove = 3.2;
          const scale = Math.min(1, dist / 220);
          setEyeOffset({
            x: (dx / dist) * maxMove * scale,
            y: (dy / dist) * maxMove * scale,
          });
        }
      });
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // 2. Random natural blinking
  useEffect(() => {
    let blinkTimeout: ReturnType<typeof setTimeout>;
    let openTimeout: ReturnType<typeof setTimeout>;
    let doubleTimeout: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2800;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        openTimeout = setTimeout(() => {
          setIsBlinking(false);
          if (Math.random() < 0.22) {
            doubleTimeout = setTimeout(() => {
              setIsBlinking(true);
              openTimeout = setTimeout(() => {
                setIsBlinking(false);
                scheduleBlink();
              }, 115);
            }, 140);
          } else {
            scheduleBlink();
          }
        }, 130);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(openTimeout);
      clearTimeout(doubleTimeout);
    };
  }, []);

  // 3. Global expression & proactive nudge events
  useEffect(() => {
    const onMascotEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mood?: MascotMood; durationMs?: number; nudge?: MascotNudge }>).detail;
      if (!detail?.mood) return;
      if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
      setMood(detail.mood);
      if (detail.nudge) {
        setNudge(detail.nudge);
        if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = setTimeout(() => setNudge(null), detail.durationMs || 9000);
      }
      if (detail.mood !== "idle" && detail.mood !== "guiding") {
        moodTimerRef.current = setTimeout(() => {
          setMood((prev) => (prev === detail.mood ? "idle" : prev));
        }, detail.durationMs || 2400);
      }
    };
    window.addEventListener("ecm:mascot", onMascotEvent);
    return () => {
      window.removeEventListener("ecm:mascot", onMascotEvent);
      if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
      if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
    };
  }, []);

  // 4. Gentle sleepy idle after 2 minutes of inactivity
  useEffect(() => {
    const resetSleepy = () => {
      if (sleepyTimerRef.current) clearTimeout(sleepyTimerRef.current);
      setMood((prev) => (prev === "sleepy" ? "idle" : prev));
      sleepyTimerRef.current = setTimeout(() => {
        setMood((prev) => (prev === "idle" ? "sleepy" : prev));
      }, 120000);
    };
    resetSleepy();
    window.addEventListener("pointermove", resetSleepy, { passive: true });
    window.addEventListener("keydown", resetSleepy, { passive: true });
    return () => {
      window.removeEventListener("pointermove", resetSleepy);
      window.removeEventListener("keydown", resetSleepy);
      if (sleepyTimerRef.current) clearTimeout(sleepyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => clearHighlight();
  }, [clearHighlight]);

  const glideToAction = useCallback(
    (action: GuideAction, text: string) => {
      clearHighlight();
      if (action.view && action.view !== activeView) {
        onNavigateView(action.view);
      }
      if (action.settingsTab && onOpenSettingsTab) {
        onOpenSettingsTab(action.settingsTab);
      }

      setTimeout(() => {
        const target = action.selector
          ? (document.querySelector(action.selector) as HTMLElement | null)
          : null;
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          const rect = target.getBoundingClientRect();
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const mascotSize = 68;

          const spaceRight = vw - rect.right;
          const spaceLeft = rect.left;
          const placeOnRight = spaceRight >= mascotSize + 44 || spaceRight >= spaceLeft;

          const nextX = placeOnRight
            ? Math.min(vw - mascotSize - 14, rect.right + 28)
            : Math.max(14, rect.left - mascotSize - 28);
          const nextY = Math.min(
            vh - mascotSize - 18,
            Math.max(66, rect.top + rect.height / 2 - mascotSize / 2)
          );

          setHandSide(placeOnRight ? "left" : "right");
          setGuidePos({ x: nextX, y: nextY });
          setActiveGuideTip({ title: action.title, text });
          setMood("guiding");

          target.style.outline = "2.5px solid #FFA500";
          target.style.outlineOffset = "3px";
          target.style.boxShadow = "0 0 0 6px rgba(255, 165, 0, 0.22)";
          highlightElRef.current = target;
        } else {
          setActiveGuideTip({ title: action.title, text });
          setMood("happy");
        }
      }, 260);
    },
    [activeView, clearHighlight, onNavigateView, onOpenSettingsTab]
  );

  const startTour = useCallback(
    (which: "getting_started" | "audit_prep") => {
      const steps = which === "audit_prep" ? AUDIT_PREP_TOUR : GETTING_STARTED_TOUR;
      setChatOpen(false);
      setTourSteps(steps);
      setTourIndex(0);
      setNudge(null);
      glideToAction(steps[0].action, steps[0].text);
    },
    [glideToAction]
  );

  const nextTourStep = useCallback(() => {
    if (!tourSteps) {
      returnHome();
      return;
    }
    const nextIdx = tourIndex + 1;
    if (nextIdx >= tourSteps.length) {
      returnHome();
      setMood("celebrate");
      if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
      moodTimerRef.current = setTimeout(() => setMood("idle"), 2200);
      return;
    }
    setTourIndex(nextIdx);
    glideToAction(tourSteps[nextIdx].action, tourSteps[nextIdx].text);
  }, [glideToAction, returnHome, tourIndex, tourSteps]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const st = dragStartRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (!st.moved && Math.hypot(dx, dy) < 6) return;
      const now = Date.now();
      if (!st.moved) {
        st.moved = true;
        setIsDragging(true);
        shakeRef.current = {
          lastX: e.clientX,
          lastY: e.clientY,
          lastDirX: 0,
          lastDirY: 0,
          reversals: [],
          triggeredAt: shakeRef.current.triggeredAt,
        };
        if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
        if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
        setMood("scared");
        setMotionBubble({ text: pickFreshQuip("drag"), tone: "scared", key: now });
      }

      const stepX = e.clientX - shakeRef.current.lastX;
      const stepY = e.clientY - shakeRef.current.lastY;
      setDragTilt(Math.max(-14, Math.min(14, stepX * 0.65)));

      let reversed = false;
      if (Math.abs(stepX) >= 9) {
        const dirX = stepX > 0 ? 1 : -1;
        if (shakeRef.current.lastDirX !== 0 && dirX !== shakeRef.current.lastDirX) {
          reversed = true;
        }
        shakeRef.current.lastDirX = dirX;
        shakeRef.current.lastX = e.clientX;
      }
      if (Math.abs(stepY) >= 9) {
        const dirY = stepY > 0 ? 1 : -1;
        if (shakeRef.current.lastDirY !== 0 && dirY !== shakeRef.current.lastDirY) {
          reversed = true;
        }
        shakeRef.current.lastDirY = dirY;
        shakeRef.current.lastY = e.clientY;
      }

      if (reversed) {
        const recent = [...shakeRef.current.reversals, now].filter((t) => now - t <= 750);
        shakeRef.current.reversals = recent;
        if (recent.length >= 3 && now - shakeRef.current.triggeredAt > 900) {
          shakeRef.current.triggeredAt = now;
          shakeRef.current.reversals = [];
          setIsDizzy(true);
          setMood("dizzy");
          if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
          if (dizzyTimerRef.current) clearTimeout(dizzyTimerRef.current);
          setMotionBubble({ text: pickFreshQuip("dizzy"), tone: "dizzy", key: now });
          dizzyTimerRef.current = setTimeout(() => {
            setIsDizzy(false);
            setMood((prev) => (prev === "dizzy" ? "idle" : prev));
          }, 3800);
          bubbleTimerRef.current = setTimeout(() => {
            setMotionBubble(null);
          }, 3600);
        }
      }

      const maxX = Math.max(8, window.innerWidth - 76);
      const maxY = Math.max(8, window.innerHeight - 76);
      const nextX = Math.min(maxX, Math.max(8, st.origX + dx));
      const nextY = Math.min(maxY, Math.max(8, st.origY + dy));
      setDragPos({ x: nextX, y: nextY });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const st = dragStartRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      const wasMoved = st.moved;
      if (wasMoved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 160);
      }
      dragStartRef.current = null;
      setIsDragging(false);
      setDragTilt(0);

      if (wasMoved) {
        const shakenRecently = Date.now() - shakeRef.current.triggeredAt < 2400;
        if (shakenRecently) {
          if (dizzyTimerRef.current) clearTimeout(dizzyTimerRef.current);
          dizzyTimerRef.current = setTimeout(() => {
            setIsDizzy(false);
            setMood((prev) => (prev === "dizzy" ? "idle" : prev));
          }, 3400);
          if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
          bubbleTimerRef.current = setTimeout(() => setMotionBubble(null), 3200);
        } else {
          setMood("happy");
          if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
          moodTimerRef.current = setTimeout(() => {
            setMood((prev) => (prev === "happy" ? "idle" : prev));
          }, 1800);
          if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
          setMotionBubble({ text: pickFreshQuip("drop"), tone: "drop", key: Date.now() });
          bubbleTimerRef.current = setTimeout(() => setMotionBubble(null), 2600);
        }
      }
    };

    const handleResize = () => {
      setDragPos((prev) => {
        if (!prev) return null;
        return {
          x: Math.min(Math.max(8, window.innerWidth - 76), Math.max(8, prev.x)),
          y: Math.min(Math.max(8, window.innerHeight - 76), Math.max(8, prev.y)),
        };
      });
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("resize", handleResize);
    };
  }, [pickFreshQuip]);

  const handleDragPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (guidePos) return;
    const rect = mascotRef.current?.getBoundingClientRect();
    const origX = dragPos ? dragPos.x : rect ? rect.left : 20;
    const origY = dragPos ? dragPos.y : rect ? rect.top : Math.max(8, window.innerHeight - 88);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
      moved: false,
    };
  };

  const executeChip = useCallback(
    async (msgId: string, chipIdx: number, chip: MascotChatActionChip, confirmed = false) => {
      if (chip.requiresConfirmation && !confirmed) {
        setPendingConfirm({ msgId, chipIdx, chip });
        return;
      }
      setPendingConfirm(null);
      const key = `${msgId}:${chipIdx}`;
      const act = chip.action;
      if (act.type === "navigate_view") {
        onNavigateView(act.view);
        if (act.settingsTab && onOpenSettingsTab) {
          onOpenSettingsTab(act.settingsTab);
        }
        setExecutedChips((prev) => ({ ...prev, [key]: `Opened ${act.view}` }));
        setMood("happy");
        return;
      }
      if (!onExecuteAgentAction) return;
      try {
        setMood("working");
        const result = await onExecuteAgentAction(act);
        setExecutedChips((prev) => ({
          ...prev,
          [key]: typeof result === "string" && result.trim() ? result : "Done",
        }));
        setMood("happy");
      } catch {
        setExecutedChips((prev) => ({ ...prev, [key]: "Could not complete action" }));
        setMood("alert");
      }
    },
    [onExecuteAgentAction, onNavigateView, onOpenSettingsTab]
  );

  const handleStopSending = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setChatSending(false);
    setMood("idle");
  }, []);

  const handleClearChat = useCallback(() => {
    handleStopSending();
    setPendingConfirm(null);
    setExecutedChips({});
    setChatMessages([DEFAULT_WELCOME_MSG]);
    try {
      sessionStorage.removeItem(chatStorageKey);
    } catch {
      // Ignore
    }
  }, [chatStorageKey, handleStopSending]);

  const handleCertificateFileUpload = useCallback(
    async (file: File) => {
      if (chatSending) return;
      if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: "assistant",
            content: "Please upload a PDF, PNG, JPG, or WebP certificate file.",
            isError: true,
          },
        ]);
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: "assistant",
            content: "That file is larger than 4 MB. Please upload a smaller PDF or image.",
            isError: true,
          },
        ]);
        return;
      }

      const userMsg: MascotChatMessage = {
        id: `usr_${Date.now()}`,
        role: "user",
        content: `Uploaded certificate: ${file.name}`,
        attachmentName: file.name,
      };
      setChatMessages((prev) => [...prev, userMsg]);

      if (workspaceSummary?.isDemo) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ast_${Date.now()}`,
            role: "assistant",
            content:
              `I received **${file.name}**. Automatic AI certificate scanning runs on free trial and paid accounts—start a free 14-day trial to extract tax IDs and expiration dates automatically, or open Certificates to inspect the sample PDFs.`,
            actions: [
              {
                label: "Open Certificates",
                action: { type: "navigate_view", view: "certificates" },
                variant: "primary",
              },
            ],
          },
        ]);
        setMood("happy");
        return;
      }

      setChatSending(true);
      setMood("working");
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const form = new FormData();
        form.append("file", file);
        form.append("fileName", file.name);
        if (workspaceSummary?.orgId) form.append("org_id", workspaceSummary.orgId);

        const res = await fetch("/api/ecm/ocr-certificate/", {
          method: "POST",
          credentials: "same-origin",
          body: form,
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          extracted?: {
            buyerLegalName?: string;
            stateCode?: string;
            formNumber?: string;
            taxId?: string;
            expirationDate?: string;
            confidence?: number;
          };
        } | null;

        if (!res.ok || !data?.ok || !data.extracted) {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ast_${Date.now()}`,
              role: "assistant",
              content: data?.error || "I couldn't scan that certificate right now. You can also try Bulk PDFs in the Customers tab.",
              isError: true,
              actions: [
                {
                  label: "Open Certificates",
                  action: { type: "navigate_view", view: "certificates" },
                },
              ],
            },
          ]);
          setMood("alert");
          return;
        }

        const ex = data.extracted;
        const lines = [
          `Scanned **${file.name}**:`,
          ex.buyerLegalName ? `• Buyer: **${ex.buyerLegalName}**` : null,
          ex.stateCode ? `• State: **${ex.stateCode}**` : null,
          ex.formNumber ? `• Form: **${ex.formNumber}**` : null,
          ex.taxId ? `• Tax ID: **${ex.taxId}**` : null,
          ex.expirationDate ? `• Expires: **${ex.expirationDate}**` : "• Expiration: Blanket / Not listed",
        ].filter(Boolean);

        const actions: MascotChatActionChip[] = [];
        if (ex.buyerLegalName) {
          actions.push({
            label: `Find ${ex.buyerLegalName}`,
            action: { type: "filter_customers", search: ex.buyerLegalName },
            variant: "primary",
          });
        }
        actions.push({
          label: "Open Certificates",
          action: { type: "navigate_view", view: "certificates" },
        });

        setChatMessages((prev) => [
          ...prev,
          {
            id: `ast_${Date.now()}`,
            role: "assistant",
            content: lines.join("\n"),
            actions,
          },
        ]);
        setMood("celebrate");
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ast_${Date.now()}`,
            role: "assistant",
            content: "Network error while scanning that file. Please try again.",
            isError: true,
          },
        ]);
        setMood("alert");
      } finally {
        abortControllerRef.current = null;
        setChatSending(false);
      }
    },
    [chatSending, workspaceSummary?.isDemo, workspaceSummary?.orgId]
  );

  const sendMascotMessage = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? chatInput).trim();
      if (!text || chatSending || text.length > MAX_CHAT_CHARS) return;
      if (!overrideText) setChatInput("");

      const userMsg: MascotChatMessage = {
        id: `usr_${Date.now()}`,
        role: "user",
        content: text,
      };
      const priorHistory = chatMessages
        .filter((m) => !m.isError)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      setChatMessages((prev) => [...prev, userMsg]);
      setChatSending(true);
      setMood("thinking");

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch("/api/ecm/mascot-chat/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          signal: controller.signal,
          body: JSON.stringify({
            message: text,
            history: priorHistory,
            activeView,
            isDemo: Boolean(workspaceSummary?.isDemo),
            workspaceSummary,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          reply?: string;
          actions?: MascotChatActionChip[];
          error?: string;
        } | null;

        if (!res.ok || !data?.reply) {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ast_${Date.now()}`,
              role: "assistant",
              content: data?.error || "Sorry, I couldn't answer that right now. Try again in a moment.",
              isError: true,
              retryText: text,
            },
          ]);
          setMood("alert");
        } else {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ast_${Date.now()}`,
              role: "assistant",
              content: data.reply!,
              actions: Array.isArray(data.actions) ? data.actions : undefined,
            },
          ]);
          setMood("happy");
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ast_${Date.now()}`,
              role: "assistant",
              content: "Cancelled that request.",
            },
          ]);
          return;
        }
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ast_${Date.now()}`,
            role: "assistant",
            content: "Network error reaching the AI assistant. Please try again.",
            isError: true,
            retryText: text,
          },
        ]);
        setMood("alert");
      } finally {
        abortControllerRef.current = null;
        setChatSending(false);
      }
    },
    [activeView, chatInput, chatMessages, chatSending, workspaceSummary]
  );

  const renderMessageContent = useCallback(
    (content: string, isUser: boolean) => {
      // Split by markdown links [label](url), bare https URLs, or **bold**
      const tokenRe = /(\[[^\]]+\]\((?:https?:\/\/[^\s)]+|\/[^\s)]+)\)|https?:\/\/[^\s]+|\*\*[^*]+\*\*)/g;
      const parts = content.split(tokenRe);
      return parts.map((part, idx) => {
        if (!part) return null;
        const mdLink = /^\[([^\]]+)\]\(((?:https?:\/\/[^\s)]+|\/[^\s)]+))\)$/.exec(part);
        if (mdLink) {
          const [, label, href] = mdLink;
          if (href.startsWith("/")) {
            const cleanPath = href.replace(/\/+$/, "") || "/";
            const mappedView = INTERNAL_PATH_VIEW_MAP[cleanPath];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (mappedView) onNavigateView(mappedView);
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  color: isUser ? "#d1fae5" : "#166534",
                  textDecoration: "underline",
                  fontWeight: 700,
                  fontSize: "inherit",
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          }
          return (
            <a
              key={idx}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: isUser ? "#d1fae5" : "#166534",
                textDecoration: "underline",
                fontWeight: 600,
              }}
            >
              {label}
            </a>
          );
        }
        if (/^https?:\/\/[^\s]+$/.test(part)) {
          return (
            <a
              key={idx}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: isUser ? "#d1fae5" : "#166534",
                textDecoration: "underline",
                fontWeight: 600,
              }}
            >
              {part}
            </a>
          );
        }
        const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part);
        if (boldMatch) {
          return <strong key={idx}>{boldMatch[1]}</strong>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      });
    },
    [onNavigateView]
  );

  const handleMascotClick = () => {
    if (suppressClickRef.current) return;
    if (guidePos) {
      returnHome();
      return;
    }
    setNudge(null);
    setMotionBubble(null);
    setChatOpen((v) => !v);
    setMood("happy");
  };

  const openLeftAligned =
    typeof window !== "undefined" && dragPos ? dragPos.x < window.innerWidth / 2 : true;
  const containerStyle: React.CSSProperties = guidePos
    ? {
        position: "fixed",
        left: `${guidePos.x}px`,
        top: `${guidePos.y}px`,
        zIndex: 95,
        transition: "left 0.72s cubic-bezier(0.22, 1, 0.36, 1), top 0.72s cubic-bezier(0.22, 1, 0.36, 1)",
        background: "transparent",
        pointerEvents: "auto",
      }
    : dragPos
    ? {
        position: "fixed",
        left: `${dragPos.x}px`,
        top: `${dragPos.y}px`,
        zIndex: 95,
        transition: isDragging ? "none" : "left 0.12s ease-out, top 0.12s ease-out",
        background: "transparent",
        pointerEvents: "auto",
        userSelect: isDragging ? "none" : undefined,
      }
    : {
        position: "fixed",
        left: "calc(16px + env(safe-area-inset-left, 0px))",
        bottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
        zIndex: 95,
        transition: "all 0.65s cubic-bezier(0.22, 1, 0.36, 1)",
        background: "transparent",
        pointerEvents: "auto",
      };

  const glassBubbleStyle: React.CSSProperties = {
    background: "rgba(255, 255, 255, 0.86)",
    backdropFilter: "blur(14px) saturate(160%)",
    WebkitBackdropFilter: "blur(14px) saturate(160%)",
    border: "1px solid rgba(22, 51, 110, 0.28)",
    borderRadius: "8px",
    boxShadow: "0 10px 28px rgba(7, 25, 61, 0.16)",
  };

  const showDizzy = isDizzy || mood === "dizzy";
  const showScared = !showDizzy && (isDragging || mood === "scared");
  const showHappyEyes = !showDizzy && !showScared && (mood === "happy" || mood === "celebrate");
  const showSleepy = !showDizzy && !showScared && mood === "sleepy";
  const showWorking = !showDizzy && !showScared && mood === "working";
  const showCelebrate = !showDizzy && !showScared && mood === "celebrate";
  const showAlert = !showDizzy && !showScared && mood === "alert";
  const showClosedEyes =
    !showDizzy && !showScared && ((isBlinking && !showHappyEyes && !showSleepy) || showSleepy);
  const showWink = !showDizzy && !showScared && mood === "wink";
  const showThinking = !showDizzy && !showScared && mood === "thinking";
  const pupilX = showScared ? 0 : showThinking ? 2.4 : showWorking ? 0 : eyeOffset.x;
  const pupilY = showScared ? -0.8 : showThinking ? -2.4 : showWorking ? 0.5 : eyeOffset.y;

  const mascotSize = 68;
  const mascotX = guidePos ? guidePos.x : dragPos ? dragPos.x : 20;
  const mascotY = guidePos ? guidePos.y : dragPos ? dragPos.y : viewport.h - 20 - mascotSize;

  const getDesktopBubblePos = (
    preferredWidth: number,
    estHeight: number,
    preferRightAlign: boolean
  ): React.CSSProperties => {
    const pad = 12;
    const vw = viewport.w;
    const vh = viewport.h;
    const w = Math.min(preferredWidth, Math.max(220, vw - pad * 2));
    const rawAbsLeft = preferRightAlign ? mascotX + mascotSize - w : mascotX;
    const clampedAbsLeft = Math.max(pad, Math.min(rawAbsLeft, vw - w - pad));
    const relLeft = clampedAbsLeft - mascotX;

    const spaceAbove = mascotY - pad;
    const spaceBelow = vh - (mascotY + mascotSize) - pad;
    const placeAbove = spaceAbove >= estHeight || spaceAbove >= spaceBelow;
    const availH = placeAbove ? spaceAbove - 10 : spaceBelow - 10;

    return {
      position: "absolute",
      left: `${relLeft}px`,
      right: "auto",
      width: `${w}px`,
      ...(placeAbove
        ? { bottom: `${mascotSize + 12}px`, top: "auto" }
        : { top: `${mascotSize + 12}px`, bottom: "auto" }),
      maxHeight: `${Math.max(160, Math.min(availH, 560))}px`,
      overflowY: "auto",
    };
  };

  const starterPrompts = [
    ...(workspaceSummary && workspaceSummary.pendingReviewCount > 0
      ? ["Which certificates are waiting for review?"]
      : []),
    "Which California form do SaaS buyers need?",
    "How do auto reminders work?",
    "How do I export an audit ZIP?",
  ].slice(0, 3);

  const canUploadCertInChat =
    !workspaceSummary?.role ||
    workspaceSummary.role === "owner" ||
    workspaceSummary.role === "reviewer" ||
    workspaceSummary.role === "operator";

  if (isTryActive && tryMode) {
    const effectiveTryMood = tryMode.mood || (tryMode.guideHidden ? "happy" : "guiding");
    const tryHappy = effectiveTryMood === "happy" || effectiveTryMood === "celebrate";
    const tryCelebrate = effectiveTryMood === "celebrate";
    const tryClosed = isBlinking && !tryHappy;
    const vw = viewport.w;
    const vh = viewport.h;
    const isMobileTry = vw <= 768;

    const renderTryAvatarSvg = (sizePx: number) => (
      <svg
        viewBox="0 0 120 120"
        width={sizePx}
        height={sizePx}
        style={{ display: "block", borderRadius: "50%" }}
      >
        <defs>
          <clipPath id="ecmTryMascotClip">
            <circle cx="60" cy="60" r="60" />
          </clipPath>
          <radialGradient id="ecmTryMascotBg" cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#1456B8" />
            <stop offset="72%" stopColor="#0C3F91" />
            <stop offset="100%" stopColor="#082D6B" />
          </radialGradient>
        </defs>
        <g clipPath="url(#ecmTryMascotClip)">
          <circle cx="60" cy="60" r="60" fill="url(#ecmTryMascotBg)" />
          <path
            d="M35 31 L24 17 L41 21 L49 6 L56 20 Z"
            fill="#FFA300"
            stroke="#E08800"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path
            d="M35 35 C45 27, 61 22, 68 23 C73 24, 78 33, 82 47 C86 60, 94 69, 94 79 C94 94, 81 106, 63 106 C49 106, 42 98, 41 85 C40 77, 42 71, 41 69 C35 71, 30 67, 30 62 C30 57, 34 54, 39 55 C38 47, 33 41, 35 35 Z"
            fill="#FFFFFF"
          />
          <path
            d={tryHappy ? "M44 43 Q51 37 57 41" : "M44 47 Q50 41 58 43"}
            fill="none"
            stroke="#071A3C"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d={tryHappy ? "M66 39 Q73 35 79 39" : "M66 42 Q73 38 79 42"}
            fill="none"
            stroke="#071A3C"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          {tryHappy ? (
            <>
              <path d="M49 57 Q54 51 59 56" fill="none" stroke="#071A3C" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M68 54 Q73 48 78 53" fill="none" stroke="#071A3C" strokeWidth="3.2" strokeLinecap="round" />
            </>
          ) : tryClosed ? (
            <>
              <path d="M50 56 Q54.5 58.5 59 55.5" fill="none" stroke="#071A3C" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M68 53 Q73 55.5 78 52.5" fill="none" stroke="#071A3C" strokeWidth="2.8" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse cx={55 + eyeOffset.x} cy={56 + eyeOffset.y} rx="3.3" ry="4.2" fill="#071A3C" />
              <ellipse cx={73 + eyeOffset.x} cy={53 + eyeOffset.y} rx="3.2" ry="4.1" fill="#071A3C" />
            </>
          )}
          <path d="M58 62 Q61 60 61.5 57" fill="none" stroke="#071A3C" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M66 56 L77 72 Q78 74 75 74 L67 72" fill="none" stroke="#071A3C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {tryHappy ? (
            <path d="M54 77 Q66 91 79 78" fill="none" stroke="#071A3C" strokeWidth="3.2" strokeLinecap="round" />
          ) : (
            <path d="M56 79 Q66 87 77 79" fill="none" stroke="#071A3C" strokeWidth="2.9" strokeLinecap="round" />
          )}
          <path d="M55 77 Q53 80 55 82" fill="none" stroke="#071A3C" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M71 90 L76 88.5" fill="none" stroke="#071A3C" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      </svg>
    );

    // Idle / hidden state: compact corner launcher that re-opens registration funnel or resumes guide (never AI chat)
    if (tryMode.guideHidden) {
      const fabSize = isMobileTry ? 46 : 60;
      const showPill = Boolean(tryMode.idleChipLabel) && (!isMobileTry || !idlePillCollapsed);
      return (
        <div
          data-mascot-root="true"
          style={{
            position: "fixed",
            left: "calc(12px + env(safe-area-inset-left, 0px))",
            bottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
            zIndex: 10060,
            display: "flex",
            alignItems: "center",
            gap: "8px",
            maxWidth: "calc(100vw - 24px)",
            pointerEvents: "auto",
          }}
        >
          <button
            type="button"
            onClick={() => tryMode.onMascotTapWhenIdle?.()}
            aria-label={tryMode.idleChipLabel || "Start your 14-day free trial"}
            style={{
              width: `${fabSize}px`,
              height: `${fabSize}px`,
              padding: 0,
              border: "none",
              borderRadius: "50%",
              overflow: "hidden",
              background: "transparent",
              cursor: "pointer",
              boxShadow: tryMode.showFunnelPulse
                ? "0 0 0 6px rgba(20, 86, 184, 0.28), 0 8px 22px rgba(7, 25, 61, 0.34)"
                : "0 4px 14px rgba(7, 25, 61, 0.32)",
              transition: "transform 180ms ease, box-shadow 180ms ease",
              flexShrink: 0,
            }}
          >
            {renderTryAvatarSvg(fabSize)}
          </button>
          {showPill && tryMode.idleChipLabel && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "#193b25",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.16)",
                borderRadius: "999px",
                padding: isMobileTry ? "5px 8px 5px 12px" : "8px 14px",
                boxShadow: "0 10px 24px rgba(25, 59, 37, 0.24)",
                maxWidth: isMobileTry ? "calc(100vw - 84px)" : "280px",
                minWidth: 0,
              }}
            >
              <button
                type="button"
                onClick={() => tryMode.onMascotTapWhenIdle?.()}
                style={{
                  background: "transparent",
                  color: "#ffffff",
                  border: "none",
                  padding: 0,
                  fontSize: isMobileTry ? "12px" : "12.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  minWidth: 0,
                }}
              >
                {tryMode.idleChipLabel}
              </button>
              {isMobileTry && (
                <button
                  type="button"
                  onClick={() => setIdlePillCollapsed(true)}
                  aria-label="Hide label"
                  style={{
                    background: "rgba(255,255,255,0.14)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "50%",
                    width: "20px",
                    height: "20px",
                    padding: 0,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    // Mobile view (<= 768px): sleek 2-row docked card that ALWAYS checks target position first so it NEVER covers buttons or cuts off
    if (isMobileTry) {
      const targetCenterY = tryTargetRect ? (tryTargetRect.top + tryTargetRect.bottom) / 2 : 0;
      const dockAtTop = tryTargetRect
        ? targetCenterY > vh * 0.48
        : tryMode.mobileDock === "top";
      return (
        <div
          data-mascot-root="true"
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            left: "calc(10px + env(safe-area-inset-left, 0px))",
            right: "calc(10px + env(safe-area-inset-right, 0px))",
            ...(dockAtTop
              ? { top: "calc(10px + env(safe-area-inset-top, 0px))", bottom: "auto" }
              : { bottom: "calc(10px + env(safe-area-inset-bottom, 0px))", top: "auto" }),
            zIndex: 10060,
            background: "#faf8f3",
            border: "1.5px solid #1e6b45",
            borderRadius: "14px",
            boxShadow: "0 14px 32px rgba(25, 59, 37, 0.22)",
            padding: "9px 11px",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            boxSizing: "border-box",
            maxWidth: "calc(100vw - 20px)",
            maxHeight: "34dvh",
            overflowY: "auto",
            transition: "top 0.3s ease, bottom 0.3s ease",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
            <div style={{ flexShrink: 0, width: "32px", height: "32px", borderRadius: "50%", overflow: "hidden", boxShadow: "0 2px 6px rgba(7, 25, 61, 0.25)" }}>
              {renderTryAvatarSvg(32)}
            </div>
            <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", flexWrap: "wrap", gap: "5px" }}>
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 800,
                  color: "#193b25",
                  background: "#eef2e4",
                  border: "1px solid #cdd8c0",
                  borderRadius: "999px",
                  padding: "1px 7px",
                  letterSpacing: "0.02em",
                  flexShrink: 0,
                }}
              >
                {tryMode.badge || `Step ${tryMode.stepNumber}/${tryMode.totalSteps}`}
              </span>
              <span
                style={{
                  fontSize: "12.5px",
                  fontWeight: 700,
                  color: "#17231d",
                  lineHeight: 1.25,
                  overflowWrap: "break-word",
                }}
              >
                {tryMode.title}
              </span>
            </div>
            {tryMode.onToggleVoiceMute && (
              <button
                type="button"
                onClick={tryMode.onToggleVoiceMute}
                aria-label={tryMode.voiceMuted ? "Unmute voice-over" : "Mute voice-over"}
                title={tryMode.voiceMuted ? "Unmute voice-over" : "Mute voice-over"}
                style={{
                  flexShrink: 0,
                  background: "transparent",
                  border: "none",
                  color: tryMode.voiceMuted ? "#8d9a90" : "#1e6b45",
                  width: "28px",
                  height: "28px",
                  padding: 0,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {tryMode.voiceMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            )}
            {tryMode.onDismissGuide && (
              <button
                type="button"
                onClick={tryMode.onDismissGuide}
                aria-label="Minimize guide"
                style={{
                  flexShrink: 0,
                  background: "transparent",
                  border: "none",
                  color: "#556256",
                  width: "28px",
                  height: "28px",
                  padding: 0,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "#3f4f46",
              lineHeight: 1.38,
              overflowWrap: "break-word",
              paddingLeft: "2px",
            }}
          >
            {tryMode.instruction}
          </div>
          {tryMode.ctaLabel && tryMode.onCtaClick && (
            <button
              type="button"
              onClick={tryMode.onCtaClick}
              style={{
                width: "100%",
                minHeight: "34px",
                background: "#193b25",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                padding: "7px 12px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {tryMode.ctaLabel}
            </button>
          )}
        </div>
      );
    }

    // Desktop view (> 768px): dynamically anchored beside target element without overlapping it
    const avatarSize = 58;
    const bubbleW = Math.min(264, Math.max(220, vw - 40));
    const estBubbleH = tryMode.ctaLabel ? 176 : 134;
    const pad = 14;

    let avatarX = 20;
    let avatarY = vh - avatarSize - 20;
    let pointSide: "left" | "right" | null = null;
    let bubbleX = 20;
    let bubbleY = vh - avatarSize - estBubbleH - 32;

    if (tryTargetRect) {
      const t = tryTargetRect;
      const spaceRight = vw - t.right;
      const spaceLeft = t.left;
      const canPlaceRight = spaceRight >= avatarSize + 24;
      const canPlaceLeft = spaceLeft >= avatarSize + 24;

      if (canPlaceRight && (spaceRight >= spaceLeft || spaceRight >= avatarSize + bubbleW + 32)) {
        avatarX = Math.min(vw - avatarSize - pad, t.right + 18);
        avatarY = Math.max(pad, Math.min(vh - avatarSize - pad, t.top + t.height / 2 - avatarSize / 2));
        pointSide = "left";
      } else if (canPlaceLeft) {
        avatarX = Math.max(pad, t.left - avatarSize - 18);
        avatarY = Math.max(pad, Math.min(vh - avatarSize - pad, t.top + t.height / 2 - avatarSize / 2));
        pointSide = "right";
      } else {
        avatarX = Math.max(pad, Math.min(vw - avatarSize - pad, t.left + t.width / 2 - avatarSize / 2));
        avatarY = t.top > estBubbleH + avatarSize + 36 ? Math.max(pad, t.top - avatarSize - 16) : Math.min(vh - avatarSize - pad, t.bottom + 16);
        pointSide = null;
      }

      // Position bubble adjacent to avatar, never covering the target button
      const rawBubbleX = pointSide === "left" ? avatarX + avatarSize + 10 : pointSide === "right" ? avatarX - bubbleW - 10 : avatarX - bubbleW / 2 + avatarSize / 2;
      const overlapsHoriz = (bx: number) => bx < t.right + 8 && bx + bubbleW > t.left - 8;
      const overlapsVert = (by: number) => by < t.bottom + 8 && by + estBubbleH > t.top - 8;

      bubbleX = Math.max(pad, Math.min(vw - bubbleW - pad, rawBubbleX));
      bubbleY = Math.max(pad, Math.min(vh - estBubbleH - pad, avatarY - 12));

      if (overlapsHoriz(bubbleX) && overlapsVert(bubbleY)) {
        // Flip above or below target so target button stays 100% clickable
        if (t.top - estBubbleH - 16 >= pad) {
          bubbleY = t.top - estBubbleH - 16;
        } else if (t.bottom + 16 + estBubbleH <= vh - pad) {
          bubbleY = t.bottom + 16;
        } else {
          bubbleY = Math.max(pad, vh - estBubbleH - pad);
        }
        bubbleX = Math.max(pad, Math.min(vw - bubbleW - pad, t.left + t.width / 2 - bubbleW / 2));
      }
    }

    return (
      <div data-mascot-root="true" style={{ pointerEvents: "none", position: "fixed", inset: 0, zIndex: 10060 }}>
        {/* Dynamic Mascot Avatar */}
        <div
          ref={mascotRef}
          style={{
            position: "fixed",
            left: `${avatarX}px`,
            top: `${avatarY}px`,
            width: `${avatarSize}px`,
            height: `${avatarSize}px`,
            pointerEvents: "auto",
            transition: "left 0.36s cubic-bezier(0.22, 1, 0.36, 1), top 0.36s cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {pointSide && (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: "16px",
                left: pointSide === "left" ? "-28px" : "auto",
                right: pointSide === "right" ? "-28px" : "auto",
                width: "30px",
                height: "24px",
                transform: pointSide === "right" ? "scaleX(-1)" : undefined,
                pointerEvents: "none",
              }}
            >
              <svg
                width="30"
                height="24"
                viewBox="0 0 36 28"
                style={{
                  display: "block",
                  filter: "drop-shadow(0 2px 4px rgba(7, 25, 61, 0.28))",
                  animation: "ecmMascotPointNudge 0.85s ease-in-out infinite alternate",
                }}
              >
                <path
                  d="M34 11 C30 9, 25 9, 20 10 L7 10 C4.8 10, 3.5 11.4, 3.5 13.3 C3.5 15.2, 4.8 16.6, 7 16.6 L16 16.6 C15.5 18.8, 17 21, 19.5 21 L24 21 C28 21, 31 19, 34 17 Z"
                  fill="#FFFFFF"
                  stroke="#071A3C"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <path d="M16 16.6 L21 16.6" stroke="#071A3C" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
          )}
          {tryCelebrate && (
            <svg
              aria-hidden="true"
              viewBox="0 0 88 44"
              width="78"
              height="38"
              style={{
                position: "absolute",
                top: "-16px",
                left: "-10px",
                pointerEvents: "none",
                overflow: "visible",
              }}
            >
              <path d="M18 18 L20 11 L22 18 L29 20 L22 22 L20 29 L18 22 L11 20 Z" fill="#FFA300" />
              <path d="M44 8 L45.5 3 L47 8 L52 9.5 L47 11 L45.5 16 L44 11 L39 9.5 Z" fill="#FFD166" />
              <path d="M68 18 L69.5 13 L71 18 L76 19.5 L71 21 L69.5 26 L68 21 L63 19.5 Z" fill="#FFA300" />
            </svg>
          )}
          <button
            type="button"
            onClick={() => (tryMode.onCtaClick ? tryMode.onCtaClick() : tryMode.onMascotTapWhenIdle?.())}
            aria-label={tryMode.title}
            style={{
              width: `${avatarSize}px`,
              height: `${avatarSize}px`,
              padding: 0,
              border: "none",
              borderRadius: "50%",
              overflow: "hidden",
              background: "transparent",
              cursor: "pointer",
              display: "block",
              boxShadow: "0 4px 14px rgba(7, 25, 61, 0.32)",
            }}
          >
            {renderTryAvatarSvg(avatarSize)}
          </button>
        </div>

        {/* Dynamic Non-Overlapping Guidance Card */}
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            left: `${bubbleX}px`,
            top: `${bubbleY}px`,
            width: `${bubbleW}px`,
            pointerEvents: "auto",
            background: "#faf8f3",
            border: "1.5px solid #1e6b45",
            borderRadius: "14px",
            boxShadow: "0 16px 36px rgba(25, 59, 37, 0.2)",
            padding: "12px 14px",
            boxSizing: "border-box",
            transition: "left 0.36s cubic-bezier(0.22, 1, 0.36, 1), top 0.36s cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "6px" }}>
            <span
              style={{
                fontSize: "10.5px",
                fontWeight: 800,
                color: "#193b25",
                background: "#eef2e4",
                border: "1px solid #cdd8c0",
                borderRadius: "999px",
                padding: "2px 8px",
                letterSpacing: "0.02em",
              }}
            >
              {tryMode.badge || `Step ${tryMode.stepNumber} of ${tryMode.totalSteps}`}
            </span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0 }}>
              {tryMode.onToggleVoiceMute && (
                <button
                  type="button"
                  onClick={tryMode.onToggleVoiceMute}
                  aria-label={tryMode.voiceMuted ? "Unmute voice-over" : "Mute voice-over"}
                  title={tryMode.voiceMuted ? "Unmute voice-over" : "Mute voice-over"}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: tryMode.voiceMuted ? "#8d9a90" : "#1e6b45",
                    cursor: "pointer",
                    padding: "2px",
                    display: "inline-flex",
                    alignItems: "center",
                  }}
                >
                  {tryMode.voiceMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
              )}
              {tryMode.onDismissGuide && (
                <button
                  type="button"
                  onClick={tryMode.onDismissGuide}
                  aria-label="Minimize guide"
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#556256",
                    cursor: "pointer",
                    padding: "2px",
                    display: "inline-flex",
                    alignItems: "center",
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#17231d", marginBottom: "4px", lineHeight: 1.3 }}>
            {tryMode.title}
          </div>
          <div style={{ fontSize: "12px", color: "#3f4f46", lineHeight: 1.45 }}>
            {tryMode.instruction}
          </div>
          {tryMode.ctaLabel && tryMode.onCtaClick && (
            <button
              type="button"
              onClick={tryMode.onCtaClick}
              style={{
                marginTop: "10px",
                width: "100%",
                height: "32px",
                borderRadius: "8px",
                border: "none",
                background: "#193b25",
                color: "#ffffff",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {tryMode.ctaLabel}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isMobileView && !isTryActive) {
    return null;
  }

  return (
    <div data-mascot-root="true" style={containerStyle}>
      {/* Playful Comic Speech Bubble on Drag, Drop, and Shake */}
      {motionBubble && !activeGuideTip && (() => {
        const bubbleBelow = typeof window !== "undefined" && dragPos ? dragPos.y < 130 : false;
        const isDizzyTone = motionBubble.tone === "dizzy";
        const bubbleBg = isDizzyTone
          ? "linear-gradient(180deg, #f1fcee 0%, #dff5da 100%)"
          : "linear-gradient(180deg, #fafdff 0%, #ebf2fc 100%)";
        const tailFill = isDizzyTone ? "#e2f6dd" : "#edf3fc";
        const borderColor = isDizzyTone ? "#5aa962" : "#1b3c75";

        return (
          <div
            key={motionBubble.key}
            role="status"
            aria-live="polite"
            className="ecm-mascot-speech-bubble"
            style={{
              position: "absolute",
              ...(bubbleBelow ? { top: "76px", bottom: "auto" } : { bottom: "74px", top: "auto" }),
              ...(openLeftAligned ? { left: "46px", right: "auto" } : { right: "46px", left: "auto" }),
              width: "max-content",
              maxWidth: "min(212px, calc(100vw - 96px))",
              padding: "9px 14px",
              borderRadius: "18px",
              background: bubbleBg,
              border: `1.6px solid ${borderColor}`,
              color: "#0b1c3f",
              fontSize: "12.5px",
              fontWeight: 800,
              letterSpacing: "-0.01em",
              lineHeight: 1.32,
              textAlign: "center",
              boxShadow: "0 10px 24px rgba(7, 25, 61, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
              pointerEvents: "none",
              zIndex: 94,
              whiteSpace: "normal",
              transformOrigin: `${openLeftAligned ? "16px" : "calc(100% - 16px)"} ${bubbleBelow ? "top" : "bottom"}`,
            }}
          >
            <span>{motionBubble.text}</span>
            <svg
              aria-hidden="true"
              width="18"
              height="13"
              viewBox="0 0 18 13"
              fill="none"
              style={{
                position: "absolute",
                ...(bubbleBelow ? { top: "-11px" } : { bottom: "-11px" }),
                ...(openLeftAligned ? { left: "14px" } : { right: "14px" }),
                transform: `${openLeftAligned ? "" : "scaleX(-1)"} ${bubbleBelow ? "scaleY(-1)" : ""}`.trim() || undefined,
                display: "block",
              }}
            >
              <path
                d="M2 1 C2 6.5, 4.5 10.5, 1 12 C7.5 11.5, 12.5 8, 15.5 1"
                fill={tailFill}
                stroke={borderColor}
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M2.5 0.6 H15" stroke={tailFill} strokeWidth="2.4" />
            </svg>
          </div>
        );
      })()}

      {/* Proactive Nudge Pill */}
      {nudge && !activeGuideTip && !chatOpen && (
        <div
          role="status"
          style={{
            ...glassBubbleStyle,
            ...(isMobileView
              ? {
                  position: "fixed",
                  bottom: "clamp(90px, 14vh, 110px)",
                  left: "clamp(12px, 4vw, 20px)",
                  right: "clamp(12px, 4vw, 20px)",
                  width: "auto",
                  maxWidth: "300px",
                }
              : getDesktopBubblePos(276, 90, !openLeftAligned)),
            padding: "9px 11px",
            zIndex: isMobileView ? 10025 : 95,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            boxSizing: "border-box",
          }}
        >
          <span style={{ fontSize: "11.8px", fontWeight: 600, color: "#0b1f44", lineHeight: 1.35 }}>
            {nudge.text}
          </span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0 }}>
            {nudge.action && onExecuteAgentAction && (
              <button
                type="button"
                onClick={() => {
                  const act = nudge.action!;
                  setNudge(null);
                  void onExecuteAgentAction(act);
                }}
                style={{
                  height: "24px",
                  padding: "0 9px",
                  borderRadius: "4px",
                  border: "none",
                  background: "#17231d",
                  color: "#ffffff",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {nudge.actionLabel || "Open"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNudge(null)}
              aria-label="Dismiss"
              style={{
                background: "transparent",
                border: "none",
                color: "#64748b",
                cursor: "pointer",
                padding: "2px",
              }}
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Sleek Translucent Guide Tip (multi-step tours) */}
      {activeGuideTip && (
        <div
          role="status"
          style={{
            ...glassBubbleStyle,
            ...(isMobileView
              ? {
                  position: "fixed",
                  bottom: "clamp(90px, 14vh, 120px)",
                  left: "clamp(12px, 4vw, 24px)",
                  right: "clamp(12px, 4vw, 24px)",
                  width: "auto",
                  maxWidth: "300px",
                  maxHeight: "min(65vh, 420px)",
                  overflowY: "auto",
                }
              : getDesktopBubblePos(
                  280,
                  220,
                  handSide === "left" || mascotX + mascotSize / 2 > viewport.w / 2
                )),
            padding: "10px 12px",
            zIndex: isMobileView ? 10025 : 95,
            boxSizing: "border-box",
          }}
        >
          {tourSteps && (
            <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#1e40af", marginBottom: "4px" }}>
              {activeGuideTip.title || `Step ${tourIndex + 1}`} · {tourIndex + 1} of {tourSteps.length}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "8px" }}>
            <div style={{ fontSize: "12px", color: "#0b1f44", lineHeight: 1.45, fontWeight: 500 }}>
              {activeGuideTip.text}
            </div>
            <button
              type="button"
              onClick={returnHome}
              aria-label="Close"
              style={{
                background: "transparent",
                border: "none",
                color: "#475569",
                cursor: "pointer",
                padding: "1px",
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
          </div>
          <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
            {tourSteps && tourIndex < tourSteps.length - 1 ? (
              <>
                <button
                  type="button"
                  onClick={nextTourStep}
                  style={{
                    flex: 1,
                    height: "27px",
                    borderRadius: "4px",
                    border: "1px solid rgba(15, 43, 99, 0.35)",
                    background: "rgba(15, 43, 99, 0.92)",
                    color: "#ffffff",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Next →
                </button>
                <button
                  type="button"
                  onClick={returnHome}
                  style={{
                    height: "27px",
                    padding: "0 10px",
                    borderRadius: "4px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#475569",
                    fontSize: "11px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Skip
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={tourSteps ? nextTourStep : returnHome}
                style={{
                  width: "100%",
                  height: "27px",
                  borderRadius: "4px",
                  border: "1px solid rgba(15, 43, 99, 0.35)",
                  background: "rgba(15, 43, 99, 0.9)",
                  color: "#ffffff",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                }}
              >
                <RotateCcw size={11} /> Done
              </button>
            )}
          </div>
        </div>
      )}

      {/* AI Mascot Chat Popover */}
      {chatOpen && !activeGuideTip && (
        <div
          role="dialog"
          aria-label="SaaSTaxCalc AI Assistant"
          onPointerDown={(e) => e.stopPropagation()}
          onDragOver={(e) => {
            if (!canUploadCertInChat) return;
            e.preventDefault();
            setIsDragFileOver(true);
          }}
          onDragLeave={() => setIsDragFileOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragFileOver(false);
            if (!canUploadCertInChat) return;
            const file = e.dataTransfer?.files?.[0];
            if (file) void handleCertificateFileUpload(file);
          }}
          style={{
            ...(isMobileView
              ? {
                  position: "fixed",
                  bottom: "calc(92px + env(safe-area-inset-bottom, 0px))",
                  left: "12px",
                  right: "12px",
                  width: "auto",
                  maxHeight: "68dvh",
                  overscrollBehavior: "contain",
                }
              : getDesktopBubblePos(360, 440, !openLeftAligned)),
            background: "#faf8f3",
            border: isDragFileOver ? "2px dashed #193b25" : "1px solid #d6d0c4",
            borderRadius: "14px",
            boxShadow: "0 18px 42px rgba(25, 59, 37, 0.18), 0 2px 8px rgba(0, 0, 0, 0.06)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            zIndex: isMobileView ? 10025 : 96,
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 12px",
              background: "#193b25",
              color: "#ffffff",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
              <Sparkles size={15} style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "13px", fontWeight: 700, lineHeight: 1.2 }}>
                  SaaSTaxCalc AI
                </div>
                <div style={{ fontSize: "10.5px", opacity: 0.82, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {workspaceSummary?.isDemo
                    ? "Interactive demo assistant"
                    : workspaceSummary?.role === "viewer"
                      ? "Read-only auditor mode"
                      : "Exemption & compliance assistant"}
                </div>
              </div>
            </div>

            <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => startTour("getting_started")}
                title="Take a 3-step guided tour"
                aria-label="Start guided tour"
                style={{
                  background: "rgba(255,255,255,0.14)",
                  border: "none",
                  borderRadius: "6px",
                  color: "#ffffff",
                  height: "26px",
                  padding: "0 8px",
                  fontSize: "11px",
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  cursor: "pointer",
                }}
              >
                <Compass size={12} />
                <span>Tour</span>
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear conversation"
                aria-label="Clear conversation"
                style={{
                  background: "rgba(255,255,255,0.12)",
                  border: "none",
                  borderRadius: "6px",
                  color: "#ffffff",
                  width: "26px",
                  height: "26px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <Trash2 size={13} />
              </button>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Close AI chat"
                style={{
                  background: "rgba(255,255,255,0.12)",
                  border: "none",
                  borderRadius: "6px",
                  color: "#ffffff",
                  width: "26px",
                  height: "26px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={chatScrollRef}
            style={{
              flex: 1,
              minHeight: "200px",
              maxHeight: isMobileView ? "44vh" : "290px",
              overflowY: "auto",
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            {chatMessages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: isUser ? "flex-end" : "flex-start",
                    maxWidth: "88%",
                    display: "flex",
                    flexDirection: "column",
                    gap: "5px",
                  }}
                >
                  <div
                    style={{
                      padding: "8px 11px",
                      borderRadius: isUser ? "12px 12px 3px 12px" : "12px 12px 12px 3px",
                      background: isUser ? "#193b25" : msg.isError ? "#fef2f2" : "#efeae0",
                      border: msg.isError ? "1px solid #fecaca" : undefined,
                      color: isUser ? "#ffffff" : msg.isError ? "#991b1b" : "#1f2a22",
                      fontSize: "12.5px",
                      lineHeight: 1.45,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {renderMessageContent(msg.content, isUser)}
                  </div>

                  {/* Action Chips */}
                  {!isUser && msg.actions && msg.actions.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                      {msg.actions.map((chip, chipIdx) => {
                        const execKey = `${msg.id}:${chipIdx}`;
                        const execStatus = executedChips[execKey];
                        const isConfirming =
                          pendingConfirm?.msgId === msg.id && pendingConfirm?.chipIdx === chipIdx;

                        if (isConfirming) {
                          return (
                            <div
                              key={chipIdx}
                              style={{
                                width: "100%",
                                background: "#fffbeb",
                                border: "1px solid #fcd34d",
                                borderRadius: "8px",
                                padding: "8px 10px",
                                fontSize: "11.5px",
                                color: "#78350f",
                              }}
                            >
                              <div style={{ fontWeight: 600, marginBottom: "6px" }}>
                                {chip.confirmMessage || `Confirm "${chip.label}"?`}
                              </div>
                              <div style={{ display: "flex", gap: "6px" }}>
                                <button
                                  type="button"
                                  onClick={() => void executeChip(msg.id, chipIdx, chip, true)}
                                  style={{
                                    padding: "4px 10px",
                                    borderRadius: "6px",
                                    border: "none",
                                    background: chip.variant === "danger" ? "#dc2626" : "#193b25",
                                    color: "#ffffff",
                                    fontSize: "11px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingConfirm(null)}
                                  style={{
                                    padding: "4px 10px",
                                    borderRadius: "6px",
                                    border: "1px solid #d6d0c4",
                                    background: "#ffffff",
                                    color: "#475569",
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={chipIdx}
                            type="button"
                            onClick={() => void executeChip(msg.id, chipIdx, chip, false)}
                            style={{
                              background:
                                execStatus
                                  ? "#ecfdf5"
                                  : chip.variant === "primary"
                                    ? "#193b25"
                                    : chip.variant === "danger"
                                      ? "#fef2f2"
                                      : "#ffffff",
                              border:
                                execStatus
                                  ? "1px solid #86efac"
                                  : chip.variant === "primary"
                                    ? "1px solid #193b25"
                                    : chip.variant === "danger"
                                      ? "1px solid #fca5a5"
                                      : "1px solid #d6d0c4",
                              borderRadius: "999px",
                              padding: "4px 10px",
                              fontSize: "11px",
                              fontWeight: 600,
                              color:
                                execStatus
                                  ? "#166534"
                                  : chip.variant === "primary"
                                    ? "#ffffff"
                                    : chip.variant === "danger"
                                      ? "#b91c1c"
                                      : "#193b25",
                              cursor: "pointer",
                            }}
                          >
                            {execStatus ? `✓ ${execStatus}` : chip.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Copy / Retry Row for Assistant Messages */}
                  {!isUser && msg.id !== "welcome" && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", paddingLeft: "2px" }}>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard?.writeText(msg.content).catch(() => {});
                          setCopiedMsgId(msg.id);
                          setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 1600);
                        }}
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: 0,
                          fontSize: "10.5px",
                          color: "#64748b",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "3px",
                          cursor: "pointer",
                        }}
                      >
                        {copiedMsgId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                        <span>{copiedMsgId === msg.id ? "Copied" : "Copy"}</span>
                      </button>
                      {msg.retryText && (
                        <button
                          type="button"
                          onClick={() => void sendMascotMessage(msg.retryText)}
                          style={{
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            fontSize: "10.5px",
                            color: "#193b25",
                            fontWeight: 600,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                            cursor: "pointer",
                          }}
                        >
                          <RotateCcw size={11} />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {chatSending && (
              <div
                style={{
                  alignSelf: "flex-start",
                  padding: "8px 11px",
                  borderRadius: "12px 12px 12px 3px",
                  background: "#efeae0",
                  color: "#556256",
                  fontSize: "12px",
                }}
              >
                Thinking…
              </div>
            )}

            {chatMessages.length === 1 && !chatSending && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMascotMessage(prompt)}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #d6d0c4",
                      borderRadius: "999px",
                      padding: "5px 10px",
                      fontSize: "11.5px",
                      color: "#193b25",
                      fontWeight: 600,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Character counter near limit */}
          {chatInput.length >= 1500 && (
            <div
              style={{
                padding: "2px 12px",
                fontSize: "10.5px",
                textAlign: "right",
                color: chatInput.length > MAX_CHAT_CHARS ? "#dc2626" : "#64748b",
                background: "#ffffff",
              }}
            >
              {chatInput.length.toLocaleString()} / {MAX_CHAT_CHARS.toLocaleString()}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMascotMessage();
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "9px 10px",
              borderTop: "1px solid #e5e0d5",
              background: "#ffffff",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleCertificateFileUpload(file);
              }}
            />
            {canUploadCertInChat && (
              <button
                type="button"
                disabled={chatSending}
                onClick={() => fileInputRef.current?.click()}
                title="Upload certificate PDF or image to scan"
                aria-label="Upload certificate file"
                style={{
                  height: "34px",
                  width: "34px",
                  borderRadius: "8px",
                  border: "1px solid #d6d0c4",
                  background: "#faf8f3",
                  color: "#193b25",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: chatSending ? "not-allowed" : "pointer",
                  flexShrink: 0,
                }}
              >
                <Paperclip size={14} />
              </button>
            )}
            <input
              type="text"
              value={chatInput}
              maxLength={MAX_CHAT_CHARS + 50}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about certs, forms, or drop a PDF…"
              disabled={chatSending}
              style={{
                flex: 1,
                minWidth: 0,
                height: isMobileView ? "40px" : "34px",
                padding: "0 10px",
                borderRadius: "8px",
                border: "1px solid #d6d0c4",
                background: "#faf8f3",
                color: "#1f2a22",
                fontSize: isMobileView ? "16px" : "12.5px",
                outline: "none",
              }}
            />
            {chatSending ? (
              <button
                type="button"
                onClick={handleStopSending}
                title="Stop generating"
                aria-label="Stop generating"
                style={{
                  height: "34px",
                  width: "34px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#b91c1c",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <Square size={12} fill="#ffffff" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!chatInput.trim() || chatInput.length > MAX_CHAT_CHARS}
                aria-label="Send message"
                style={{
                  height: "34px",
                  width: "34px",
                  borderRadius: "8px",
                  border: "none",
                  background:
                    !chatInput.trim() || chatInput.length > MAX_CHAT_CHARS ? "#c7cec8" : "#193b25",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor:
                    !chatInput.trim() || chatInput.length > MAX_CHAT_CHARS ? "not-allowed" : "pointer",
                  flexShrink: 0,
                }}
              >
                <Send size={14} />
              </button>
            )}
          </form>
        </div>
      )}

      {/* Perfectly Cut Circular Mascot + Pop-Out Pointing Hand */}
      <div
        ref={mascotRef}
        onPointerDown={handleDragPointerDown}
        style={{
          position: "relative",
          width: "68px",
          height: "68px",
          background: "transparent",
          cursor: isDragging ? "grabbing" : "grab",
          touchAction: "none",
        }}
      >
        {mood === "guiding" && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: "20px",
              left: handSide === "left" ? "-34px" : "auto",
              right: handSide === "right" ? "-34px" : "auto",
              width: "36px",
              height: "28px",
              transform: handSide === "right" ? "scaleX(-1)" : undefined,
              pointerEvents: "none",
            }}
          >
            <svg
              width="36"
              height="28"
              viewBox="0 0 36 28"
              style={{
                display: "block",
                filter: "drop-shadow(0 2px 4px rgba(7, 25, 61, 0.28))",
                animation: "ecmMascotPointNudge 0.85s ease-in-out infinite alternate",
              }}
            >
              <path
                d="M34 11 C30 9, 25 9, 20 10 L7 10 C4.8 10, 3.5 11.4, 3.5 13.3 C3.5 15.2, 4.8 16.6, 7 16.6 L16 16.6 C15.5 18.8, 17 21, 19.5 21 L24 21 C28 21, 31 19, 34 17 Z"
                fill="#FFFFFF"
                stroke="#071A3C"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M16 16.6 L21 16.6" stroke="#071A3C" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </div>
        )}

        {showThinking && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: "-8px",
              right: "-4px",
              background: "rgba(255, 255, 255, 0.88)",
              backdropFilter: "blur(8px)",
              border: "1.5px solid #071A3C",
              borderRadius: "999px",
              padding: "2px 6px",
              fontSize: "10px",
              fontWeight: 800,
              color: "#17231d",
              letterSpacing: "1px",
              pointerEvents: "none",
            }}
          >
            •••
          </div>
        )}

        {showSleepy && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: "-6px",
              right: "2px",
              fontSize: "11px",
              fontWeight: 800,
              color: "#17231d",
              background: "rgba(255, 255, 255, 0.85)",
              border: "1px solid rgba(15, 43, 99, 0.25)",
              borderRadius: "999px",
              padding: "1px 5px",
              pointerEvents: "none",
              animation: "ecmMascotFloatZ 2.2s ease-in-out infinite",
            }}
          >
            z
          </div>
        )}

        {showAlert && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: "1px",
              right: "1px",
              width: "13px",
              height: "13px",
              borderRadius: "50%",
              background: "#f59e0b",
              border: "2px solid #ffffff",
              boxShadow: "0 0 0 3px rgba(245, 158, 11, 0.35)",
              pointerEvents: "none",
              animation: "ecmMascotPulseDot 1.2s ease-in-out infinite",
            }}
          />
        )}

        {showWorking && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: "-4px",
              borderRadius: "50%",
              border: "2.5px solid rgba(255, 163, 0, 0.22)",
              borderTopColor: "#FFA300",
              borderRightColor: "#FFFFFF",
              pointerEvents: "none",
              animation: "ecmMascotSpin 0.9s linear infinite",
            }}
          />
        )}

        {showCelebrate && (
          <svg
            aria-hidden="true"
            viewBox="0 0 88 44"
            width="88"
            height="44"
            style={{
              position: "absolute",
              top: "-18px",
              left: "-10px",
              pointerEvents: "none",
              overflow: "visible",
              animation: "ecmMascotSparkle 0.9s ease-out infinite alternate",
            }}
          >
            <path d="M18 18 L20 11 L22 18 L29 20 L22 22 L20 29 L18 22 L11 20 Z" fill="#FFA300" />
            <path d="M44 8 L45.5 3 L47 8 L52 9.5 L47 11 L45.5 16 L44 11 L39 9.5 Z" fill="#FFD166" />
            <path d="M68 18 L69.5 13 L71 18 L76 19.5 L71 21 L69.5 26 L68 21 L63 19.5 Z" fill="#FFA300" />
          </svg>
        )}

        {showDizzy && (
          <div
            aria-hidden="true"
            className="ecm-mascot-birds-ring"
            style={{
              position: "absolute",
              top: "-24px",
              left: "-16px",
              width: "100px",
              height: "42px",
              pointerEvents: "none",
              zIndex: 91,
            }}
          >
            {[
              { delay: "0s", color: "#FACC15", wing: "#EAB308" },
              { delay: "-0.45s", color: "#38BDF8", wing: "#0284C7" },
              { delay: "-0.9s", color: "#FDBA74", wing: "#EA580C" },
              { delay: "-1.35s", color: "#FDE047", wing: "#CA8A04" },
            ].map((b, i) => (
              <span
                key={i}
                className="ecm-mascot-bird"
                style={{
                  animationDelay: b.delay,
                }}
              >
                <svg width="18" height="14" viewBox="0 0 24 18" fill="none">
                  <ellipse cx="11" cy="10.5" rx="6.5" ry="4.6" fill={b.color} stroke="#0b1f44" strokeWidth="1.3" />
                  <path d="M16.5 9.2 L22 7.8 L17.4 11.4 Z" fill="#F97316" stroke="#0b1f44" strokeWidth="1" strokeLinejoin="round" />
                  <path d="M7 8.5 Q3.5 2 10.5 5.5" fill={b.wing} stroke="#0b1f44" strokeWidth="1.2" strokeLinecap="round" />
                  <path d="M4.5 10.5 L1 8.5 L2.4 12.2 Z" fill={b.wing} stroke="#0b1f44" strokeWidth="1" />
                  <circle cx="14.2" cy="9.2" r="1.2" fill="#0b1f44" />
                </svg>
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleMascotClick}
          title={guidePos ? "Return to corner" : "Ask assistant (drag to move!)"}
          aria-label="Open assistant"
          className={showDizzy ? "ecm-mascot-btn-dizzy" : showScared ? "ecm-mascot-btn-scared" : ""}
          style={{
            width: "68px",
            height: "68px",
            padding: 0,
            margin: 0,
            border: "none",
            borderRadius: "50%",
            overflow: "hidden",
            background: "transparent",
            cursor: isDragging ? "grabbing" : "grab",
            display: "block",
            boxShadow: isDragging
              ? "0 12px 26px rgba(7, 25, 61, 0.36)"
              : "0 4px 14px rgba(7, 25, 61, 0.32)",
            transform: isDragging ? `rotate(${dragTilt}deg) scale(1.06)` : undefined,
            transition: isDragging ? "transform 60ms linear" : "transform 220ms ease, box-shadow 220ms ease",
          }}
        >
          <svg
            viewBox="0 0 120 120"
            width="68"
            height="68"
            style={{ display: "block", borderRadius: "50%" }}
          >
            <defs>
              <clipPath id="ecmMascotCircleClip">
                <circle cx="60" cy="60" r="60" />
              </clipPath>
              <radialGradient id="ecmMascotBg" cx="45%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#1456B8" />
                <stop offset="72%" stopColor="#0C3F91" />
                <stop offset="100%" stopColor="#082D6B" />
              </radialGradient>
            </defs>

            <g clipPath="url(#ecmMascotCircleClip)">
              <circle cx="60" cy="60" r="60" fill="url(#ecmMascotBg)" />

              <path
                d="M35 31 L24 17 L41 21 L49 6 L56 20 Z"
                fill="#FFA300"
                stroke="#E08800"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />

              <path
                d="M35 35 C45 27, 61 22, 68 23 C73 24, 78 33, 82 47 C86 60, 94 69, 94 79 C94 94, 81 106, 63 106 C49 106, 42 98, 41 85 C40 77, 42 71, 41 69 C35 71, 30 67, 30 62 C30 57, 34 54, 39 55 C38 47, 33 41, 35 35 Z"
                fill={showDizzy ? "#E6F9E0" : "#FFFFFF"}
              />

              {showDizzy && (
                <>
                  <ellipse cx="49" cy="69" rx="6" ry="4" fill="#86EFAC" opacity="0.7" />
                  <ellipse cx="81" cy="66" rx="5.5" ry="3.8" fill="#86EFAC" opacity="0.7" />
                </>
              )}

              {showScared && (
                <path
                  d="M83 34 C86 39, 87 43, 83 45 C79 43, 80 39, 83 34 Z"
                  fill="#38BDF8"
                  stroke="#0284C7"
                  strokeWidth="1"
                  style={{ animation: "ecmMascotSweat 0.7s ease-in-out infinite" }}
                />
              )}

              <path
                d={
                  showDizzy
                    ? "M43 44 Q51 48 58 43"
                    : showScared
                      ? "M42 38 Q50 30 58 37"
                      : showWorking
                        ? "M44 45 L58 47"
                        : showAlert
                          ? "M43 42 Q50 35 58 40"
                          : showThinking
                            ? "M44 46 Q50 40 57 43"
                            : showHappyEyes
                              ? "M44 43 Q51 37 57 41"
                              : "M44 47 Q50 41 58 43"
                }
                fill="none"
                stroke="#071A3C"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d={
                  showDizzy
                    ? "M66 42 Q73 46 80 39"
                    : showScared
                      ? "M65 35 Q73 28 81 35"
                      : showWorking
                        ? "M66 45 L79 42"
                        : showAlert
                          ? "M66 38 Q73 33 80 38"
                          : showThinking
                            ? "M66 43 Q73 41 79 44"
                            : showHappyEyes
                              ? "M66 39 Q73 35 79 39"
                              : "M66 42 Q73 38 79 42"
                }
                fill="none"
                stroke="#071A3C"
                strokeWidth="3.8"
                strokeLinecap="round"
              />

              {showDizzy ? (
                <>
                  <g style={{ transformOrigin: "55px 56px", animation: "ecmMascotSpin 1.1s linear infinite" }}>
                    <circle cx="55" cy="56" r="5.6" fill="none" stroke="#071A3C" strokeWidth="2" />
                    <path d="M55 56 m-2.6 0 a2.6 2.6 0 1 0 5.2 0 a1.8 1.8 0 1 0 -3.6 0" fill="none" stroke="#071A3C" strokeWidth="1.9" strokeLinecap="round" />
                  </g>
                  <g style={{ transformOrigin: "73px 53px", animation: "ecmMascotSpin 1.1s linear infinite reverse" }}>
                    <circle cx="73" cy="53" r="5.5" fill="none" stroke="#071A3C" strokeWidth="2" />
                    <path d="M73 53 m-2.5 0 a2.5 2.5 0 1 0 5 0 a1.7 1.7 0 1 0 -3.4 0" fill="none" stroke="#071A3C" strokeWidth="1.9" strokeLinecap="round" />
                  </g>
                </>
              ) : showScared ? (
                <>
                  <circle cx="55" cy="55" r="6.2" fill="#FFFFFF" stroke="#071A3C" strokeWidth="2.3" />
                  <circle cx="55" cy="55" r="2.1" fill="#071A3C" />
                  <circle cx="73" cy="52" r="6.1" fill="#FFFFFF" stroke="#071A3C" strokeWidth="2.3" />
                  <circle cx="73" cy="52" r="2.1" fill="#071A3C" />
                </>
              ) : showHappyEyes ? (
                <>
                  <path d="M49 57 Q54 51 59 56" fill="none" stroke="#071A3C" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M68 54 Q73 48 78 53" fill="none" stroke="#071A3C" strokeWidth="3.2" strokeLinecap="round" />
                </>
              ) : (
                <>
                  {showClosedEyes ? (
                    <path d="M50 56 Q54.5 58.5 59 55.5" fill="none" stroke="#071A3C" strokeWidth="2.8" strokeLinecap="round" />
                  ) : (
                    <ellipse cx={55 + pupilX} cy={56 + pupilY} rx="3.3" ry={showAlert ? 4.8 : 4.2} fill="#071A3C" />
                  )}
                  {showClosedEyes || showWink ? (
                    <path d="M68 53 Q73 55.5 78 52.5" fill="none" stroke="#071A3C" strokeWidth="2.8" strokeLinecap="round" />
                  ) : (
                    <ellipse cx={73 + pupilX} cy={53 + pupilY} rx="3.2" ry={showAlert ? 4.7 : 4.1} fill="#071A3C" />
                  )}
                </>
              )}

              <path d="M58 62 Q61 60 61.5 57" fill="none" stroke="#071A3C" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M66 56 L77 72 Q78 74 75 74 L67 72" fill="none" stroke="#071A3C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

              {showDizzy ? (
                <path d="M55 84 Q59 79 63 84 T71 84 T78 82" fill="none" stroke="#071A3C" strokeWidth="2.8" strokeLinecap="round" />
              ) : showScared ? (
                <ellipse cx="66" cy="84" rx="5.4" ry="6.8" fill="#071A3C" />
              ) : showThinking || showWorking ? (
                <path d="M59 83 Q65 81 71 83" fill="none" stroke="#071A3C" strokeWidth="2.8" strokeLinecap="round" />
              ) : showSleepy ? (
                <path d="M61 83 Q66 85 71 82" fill="none" stroke="#071A3C" strokeWidth="2.5" strokeLinecap="round" />
              ) : showHappyEyes ? (
                <path d="M54 77 Q66 91 79 78" fill="none" stroke="#071A3C" strokeWidth="3.2" strokeLinecap="round" />
              ) : (
                <path d="M56 79 Q66 87 77 79" fill="none" stroke="#071A3C" strokeWidth="2.9" strokeLinecap="round" />
              )}

              {!showScared && !showDizzy && (
                <>
                  <path d="M55 77 Q53 80 55 82" fill="none" stroke="#071A3C" strokeWidth="2.1" strokeLinecap="round" />
                  <path d="M71 90 L76 88.5" fill="none" stroke="#071A3C" strokeWidth="2.6" strokeLinecap="round" />
                </>
              )}
            </g>
          </svg>
        </button>
      </div>

      <style jsx>{`
        @keyframes ecmMascotPointNudge {
          0% {
            transform: translateX(0px);
          }
          100% {
            transform: translateX(-5px);
          }
        }
        @keyframes ecmMascotSpin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes ecmMascotSparkle {
          0% {
            opacity: 0.55;
            transform: scale(0.92) translateY(2px);
          }
          100% {
            opacity: 1;
            transform: scale(1.06) translateY(-2px);
          }
        }
        @keyframes ecmMascotPulseDot {
          0%, 100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.18);
          }
        }
        @keyframes ecmMascotFloatZ {
          0%, 100% {
            opacity: 0.7;
            transform: translateY(0px);
          }
          50% {
            opacity: 1;
            transform: translateY(-3px);
          }
        }
        @keyframes ecmMascotBubblePop {
          0% {
            opacity: 0;
            transform: translateY(6px) scale(0.92);
          }
          100% {
            opacity: 1;
            transform: translateY(0px) scale(1);
          }
        }
        @keyframes ecmMascotSweat {
          0%, 100% {
            transform: translateY(0px);
            opacity: 0.95;
          }
          50% {
            transform: translateY(4px);
            opacity: 0.7;
          }
        }
        @keyframes ecmMascotDizzySway {
          0%, 100% {
            transform: rotate(-7deg);
          }
          50% {
            transform: rotate(7deg);
          }
        }
        @keyframes ecmMascotBirdOrbit {
          0% {
            transform: translate(0px, 14px) scale(0.82);
            opacity: 0.75;
            z-index: 1;
          }
          25% {
            transform: translate(40px, 4px) scale(1.08);
            opacity: 1;
            z-index: 3;
          }
          50% {
            transform: translate(80px, 14px) scale(0.84);
            opacity: 0.78;
            z-index: 1;
          }
          75% {
            transform: translate(40px, 23px) scale(0.66);
            opacity: 0.55;
            z-index: 0;
          }
          100% {
            transform: translate(0px, 14px) scale(0.82);
            opacity: 0.75;
            z-index: 1;
          }
        }
        @keyframes ecmMascotBubbleFloat {
          0%, 100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-3px);
          }
        }
        .ecm-mascot-speech-bubble {
          animation:
            ecmMascotBubblePop 300ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards,
            ecmMascotBubbleFloat 2.2s ease-in-out 300ms infinite;
        }
        .ecm-mascot-bird {
          position: absolute;
          top: 0;
          left: 0;
          display: inline-flex;
          animation: ecmMascotBirdOrbit 1.8s linear infinite;
        }
        .ecm-mascot-btn-dizzy {
          animation: ecmMascotDizzySway 0.65s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ecm-mascot-bird,
          .ecm-mascot-btn-dizzy,
          .ecm-mascot-speech-bubble {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
