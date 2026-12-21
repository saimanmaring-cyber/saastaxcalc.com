"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getActiveOrg } from "@/lib/ecm/ecmSession";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Mail,
  Pencil,
  Play,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  EcmCustomer,
  EcmReminderCampaignOptions,
  EcmReminderRepeatMode,
  EcmWorkspaceState,
} from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import {
  SCHEDULE_HOURS,
  SCHEDULE_MINUTES,
  US_SCHEDULE_TIMEZONES,
  formatCurrentTimeInZone,
  formatScheduledSummary,
  getTimeZoneDateParts,
  zonedDateTimeToUtcDate,
} from "@/components/ecm/EcmModals";

export interface ReminderCandidateItem {
  customer: EcmCustomer;
  status?: string;
  reason: string;
  daysSinceLastReminder?: number | null;
  lastSentAt?: string | null;
  nextScheduledAt?: string | null;
}

export interface EcmRemindersScheduleModalProps {
  ws: EcmWorkspaceState;
  candidates: ReminderCandidateItem[];
  preselectedCustomerIds?: string[];
  canEdit: boolean;
  canSendEmails: boolean;
  initialMode?: "send" | "auto";
  onClose: () => void;
  onConfirmSend: (
    customerIds: string[],
    scheduledAtIso?: string,
    options?: EcmReminderCampaignOptions
  ) => void;
  onSaveAuto: (settings: {
    enabled: boolean;
    reminderDays: number[];
    hour: string;
    minute: string;
    meridiem: "AM" | "PM";
    timeZone: string;
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

type StatusFilterMode = "all" | "missing" | "expiring_soon" | "expired" | "needs_fix";
type SmartPresetKey = "tomorrow" | "next_monday" | "custom";

const AUTO_DAY_OPTIONS = [90, 60, 30, 14, 7, 1];

const QUICK_TIME_SLOTS: Array<{
  label: string;
  hour: string;
  minute: string;
  meridiem: "AM" | "PM";
}> = [
  { label: "9:00 AM", hour: "09", minute: "00", meridiem: "AM" },
  { label: "10:00 AM", hour: "10", minute: "00", meridiem: "AM" },
  { label: "1:00 PM", hour: "01", minute: "00", meridiem: "PM" },
  { label: "3:00 PM", hour: "03", minute: "00", meridiem: "PM" },
];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const STATUS_FILTER_PILLS: Array<{ id: StatusFilterMode; label: string }> = [
  { id: "all", label: "All" },
  { id: "missing", label: "Missing" },
  { id: "expiring_soon", label: "Expiring" },
  { id: "expired", label: "Expired" },
  { id: "needs_fix", label: "Needs Fix" },
];

function getStatusMeta(status: string): { label: string; tone: "danger" | "warn" | "ok" | "neutral" } {
  switch (status) {
    case "missing":
      return { label: "Missing", tone: "danger" };
    case "expired":
      return { label: "Expired", tone: "danger" };
    case "needs_fix":
      return { label: "Needs fix", tone: "danger" };
    case "expiring_soon":
      return { label: "Expiring soon", tone: "warn" };
    case "pending_review":
      return { label: "Pending review", tone: "neutral" };
    case "valid":
      return { label: "Valid", tone: "ok" };
    default:
      return { label: "Needs action", tone: "neutral" };
  }
}

function toYmd(y: number, mZero: number, d: number): string {
  return `${y}-${String(mZero + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const [y, m, d] = ymd.split("-").map((v) => Number(v));
  const now = new Date();
  return {
    year: Number.isFinite(y) && y > 2000 ? y : now.getFullYear(),
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m - 1 : now.getMonth(),
    day: Number.isFinite(d) && d >= 1 && d <= 31 ? d : now.getDate(),
  };
}

function addDaysToYmd(ymd: string, days: number): string {
  const p = parseYmd(ymd);
  const d = new Date(Date.UTC(p.year, p.month, p.day + days));
  return toYmd(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function getNextMondayYmd(todayYmd: string): string {
  const p = parseYmd(todayYmd);
  const dow = new Date(Date.UTC(p.year, p.month, p.day)).getUTCDay();
  const delta = dow === 1 ? 7 : (8 - dow) % 7;
  return addDaysToYmd(todayYmd, delta);
}

function formatShortYmd(ymd: string): string {
  const p = parseYmd(ymd);
  const d = new Date(Date.UTC(p.year, p.month, p.day));
  return d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function normalizeHourOption(raw?: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > 12) return "09";
  const padded = String(n).padStart(2, "0");
  if (SCHEDULE_HOURS.includes(padded)) return padded;
  if (SCHEDULE_HOURS.includes(String(n))) return String(n);
  return SCHEDULE_HOURS[0] || "09";
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`remd-switch ${checked ? "is-on" : ""}`}
      onClick={onChange}
    >
      <span className="remd-switch-thumb" />
    </button>
  );
}

export function EcmRemindersScheduleModal({
  ws,
  candidates,
  preselectedCustomerIds,
  canEdit,
  canSendEmails,
  initialMode = "send",
  onClose,
  onConfirmSend,
  onSaveAuto,
  onToast,
}: EcmRemindersScheduleModalProps) {
  const initialSelected = useMemo(() => {
    if (preselectedCustomerIds && preselectedCustomerIds.length > 0) {
      return preselectedCustomerIds;
    }
    return candidates.map((c) => c.customer.id);
  }, [preselectedCustomerIds, candidates]);

  const [step, setStep] = useState<1 | 2 | 3>(() =>
    initialSelected.length > 0 || initialMode === "auto" ? 2 : 1
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => initialSelected);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterMode>("all");

  // Full timezone + exact Hour / Minute / AM-PM controls (100% preserved)
  const [deliveryMode, setDeliveryMode] = useState<"schedule" | "now">("schedule");
  const [timeZone, setTimeZone] = useState<string>(
    ws.branding?.autoReminderTimeZone || "America/New_York"
  );
  const [scheduleHour, setScheduleHour] = useState<string>(() =>
    normalizeHourOption(ws.branding?.autoReminderHour || "09")
  );
  const [scheduleMinute, setScheduleMinute] = useState<string>(
    ws.branding?.autoReminderMinute || "00"
  );
  const [scheduleMeridiem, setScheduleMeridiem] = useState<"AM" | "PM">(
    ws.branding?.autoReminderMeridiem === "PM" ? "PM" : "AM"
  );
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  const todayInZoneYmd = useMemo(() => {
    const p = getTimeZoneDateParts(nowTick, timeZone);
    return toYmd(p.year, p.month - 1, p.day);
  }, [nowTick, timeZone]);

  const tomorrowYmd = useMemo(() => addDaysToYmd(todayInZoneYmd, 1), [todayInZoneYmd]);
  const nextMondayYmd = useMemo(() => getNextMondayYmd(todayInZoneYmd), [todayInZoneYmd]);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const tz = ws.branding?.autoReminderTimeZone || "America/New_York";
    const p = getTimeZoneDateParts(new Date(), tz);
    const today = toYmd(p.year, p.month - 1, p.day);
    return addDaysToYmd(today, 1);
  });

  const initParsed = useMemo(() => parseYmd(selectedDate), [selectedDate]);
  const [calYear, setCalYear] = useState<number>(initParsed.year);
  const [calMonth, setCalMonth] = useState<number>(initParsed.month);

  // Repeat, Daily Auto-Rules, Follow-up & Safeguards
  const [repeatMode, setRepeatMode] = useState<EcmReminderRepeatMode>(
    initialMode === "auto" ? "auto_renew" : "none"
  );
  const [autoEnabled, setAutoEnabled] = useState<boolean>(
    ws.branding?.autoRemindersEnabled !== false
  );
  const [autoDays, setAutoDays] = useState<number[]>(
    ws.reminderDays && ws.reminderDays.length > 0 ? ws.reminderDays : [60, 30, 7]
  );
  const [runningAutoCheck, setRunningAutoCheck] = useState<boolean>(false);

  const [addFollowUp, setAddFollowUp] = useState<boolean>(false);
  const [followUpDays, setFollowUpDays] = useState<number>(7);
  const [autoStopOnUpload, setAutoStopOnUpload] = useState<boolean>(true);
  const [skipRecentlyEmailed, setSkipRecentlyEmailed] = useState<boolean>(true);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const scheduledUtcDate = useMemo(
    () =>
      zonedDateTimeToUtcDate(
        selectedDate,
        scheduleHour,
        scheduleMinute,
        scheduleMeridiem,
        timeZone
      ),
    [selectedDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone]
  );

  const activePreset: SmartPresetKey = useMemo(() => {
    const isNineAm =
      Number(scheduleHour) === 9 && scheduleMinute === "00" && scheduleMeridiem === "AM";
    if (isNineAm && selectedDate === tomorrowYmd) return "tomorrow";
    if (isNineAm && selectedDate === nextMondayYmd) return "next_monday";
    return "custom";
  }, [scheduleHour, scheduleMinute, scheduleMeridiem, selectedDate, tomorrowYmd, nextMondayYmd]);

  const applySmartPreset = (preset: SmartPresetKey) => {
    setDeliveryMode("schedule");
    setErrorMsg(null);
    if (preset === "tomorrow") {
      setSelectedDate(tomorrowYmd);
      const p = parseYmd(tomorrowYmd);
      setCalYear(p.year);
      setCalMonth(p.month);
      setScheduleHour(normalizeHourOption("09"));
      setScheduleMinute("00");
      setScheduleMeridiem("AM");
    } else if (preset === "next_monday") {
      setSelectedDate(nextMondayYmd);
      const p = parseYmd(nextMondayYmd);
      setCalYear(p.year);
      setCalMonth(p.month);
      setScheduleHour(normalizeHourOption("09"));
      setScheduleMinute("00");
      setScheduleMeridiem("AM");
    }
  };

  const applyQuickTime = (slot: (typeof QUICK_TIME_SLOTS)[number]) => {
    setDeliveryMode("schedule");
    setScheduleHour(normalizeHourOption(slot.hour));
    setScheduleMinute(slot.minute);
    setScheduleMeridiem(slot.meridiem);
    setErrorMsg(null);
  };

  const allItems = useMemo(() => {
    const base: ReminderCandidateItem[] =
      candidates.length > 0
        ? [...candidates]
        : ws.customers.map((customer) => ({
            customer,
            reason: "Certificate outreach",
          }));
    if (preselectedCustomerIds && preselectedCustomerIds.length > 0) {
      const existingIds = new Set(base.map((i) => i.customer.id));
      for (const pid of preselectedCustomerIds) {
        if (existingIds.has(pid)) continue;
        const found = ws.customers.find((c) => c.id === pid);
        if (found) {
          base.unshift({ customer: found, reason: "Selected customer" });
          existingIds.add(pid);
        }
      }
    }
    return base.map((item) => ({
      ...item,
      liveStatus: item.status || computeLiveCustomerStatus(item.customer),
    }));
  }, [candidates, ws.customers, preselectedCustomerIds]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilterMode, number> = {
      all: allItems.length,
      missing: 0,
      expiring_soon: 0,
      expired: 0,
      needs_fix: 0,
    };
    for (const item of allItems) {
      if (item.liveStatus in counts) {
        counts[item.liveStatus as StatusFilterMode] += 1;
      }
    }
    return counts;
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (statusFilter !== "all" && item.liveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        item.customer.companyName.toLowerCase().includes(q) ||
        item.customer.contactEmail.toLowerCase().includes(q) ||
        item.customer.stateCode.toLowerCase().includes(q)
      );
    });
  }, [allItems, searchQuery, statusFilter]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedItems = useMemo(
    () => allItems.filter((item) => selectedSet.has(item.customer.id)),
    [allItems, selectedSet]
  );

  const readyToSendItems = useMemo(() => {
    if (!skipRecentlyEmailed) return selectedItems;
    return selectedItems.filter(
      (item) =>
        item.daysSinceLastReminder === null ||
        item.daysSinceLastReminder === undefined ||
        item.daysSinceLastReminder >= 7
    );
  }, [selectedItems, skipRecentlyEmailed]);

  const skippedItems = useMemo(() => {
    if (!skipRecentlyEmailed) return [];
    return selectedItems.filter(
      (item) =>
        item.daysSinceLastReminder !== null &&
        item.daysSinceLastReminder !== undefined &&
        item.daysSinceLastReminder < 7
    );
  }, [selectedItems, skipRecentlyEmailed]);

  const selectedStatesList = useMemo(() => {
    const st = new Set<string>();
    for (const item of readyToSendItems) {
      if (item.customer.stateCode) st.add(item.customer.stateCode.toUpperCase());
    }
    return Array.from(st).sort();
  }, [readyToSendItems]);

  const recentlyEmailedCount = skippedItems.length;
  const effectiveRecipientCount = readyToSendItems.length;

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setErrorMsg(null);
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredItems.map((i) => i.customer.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredIds]);
      setSelectedIds(Array.from(merged));
    }
    setErrorMsg(null);
  };

  const toggleAutoDay = (d: number) => {
    setAutoDays((prev) => {
      const next = prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d];
      return next.sort((a, b) => b - a);
    });
  };

  const handleRunAutoNow = async () => {
    if (runningAutoCheck) return;
    setRunningAutoCheck(true);
    try {
      const res = await fetch("/api/ecm/cron-renewals/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ org_id: getActiveOrg()?.id, schedule_for_today: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        onToast(data?.error || "Could not run automatic reminder check.");
        return;
      }
      if (data.paused) {
        onToast("Automatic reminders are Off — 0 emails sent.");
        return;
      }
      if (data.sent > 0) {
        onToast(`Sent ${data.sent} automatic reminder${data.sent === 1 ? "" : "s"}.`);
      } else if (data.skippedCooldown > 0) {
        onToast(
          `0 sent — ${data.skippedCooldown} account(s) were already reminded within the last 7 days.`
        );
      } else {
        onToast("No accounts are due for automatic reminders right now.");
      }
    } catch {
      onToast("Network error while running check.");
    } finally {
      setRunningAutoCheck(false);
    }
  };

  // Calendar matrix
  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: ({ day: number; ymd: string; isPast: boolean; isToday: boolean } | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ymd = toYmd(calYear, calMonth, d);
      cells.push({
        day: d,
        ymd,
        isPast: ymd < todayInZoneYmd,
        isToday: ymd === todayInZoneYmd,
      });
    }
    return cells;
  }, [calYear, calMonth, todayInZoneYmd]);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const isAutoRulesOnly = repeatMode === "auto_renew" && selectedIds.length === 0;

  const validateScheduleStep = (): boolean => {
    setErrorMsg(null);
    if (!isAutoRulesOnly && selectedIds.length === 0) {
      setErrorMsg("Choose at least one recipient before continuing.");
      return false;
    }
    if (!isAutoRulesOnly && skipRecentlyEmailed && effectiveRecipientCount === 0) {
      setErrorMsg(
        "All selected buyers were reminded within the last 7 days. Turn off the 7-day safeguard or pick other accounts."
      );
      return false;
    }
    if (!isAutoRulesOnly && deliveryMode === "schedule") {
      if (
        !scheduledUtcDate ||
        Number.isNaN(scheduledUtcDate.getTime()) ||
        scheduledUtcDate.getTime() <= Date.now() + 60 * 1000
      ) {
        setErrorMsg(
          "Pick a future date and time (at least 2 minutes from now), or switch to Send Now."
        );
        return false;
      }
      if (scheduledUtcDate.getTime() > Date.now() + 30 * 24 * 60 * 60 * 1000) {
        setErrorMsg("Scheduled reminders can be set up to 30 days ahead.");
        return false;
      }
    }
    if (repeatMode === "auto_renew" && autoEnabled && autoDays.length === 0) {
      setErrorMsg("Pick at least one automatic reminder interval (such as 60, 30, or 7 days).");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (selectedIds.length === 0 && repeatMode !== "auto_renew") {
        setErrorMsg("Choose at least one recipient to continue.");
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!validateScheduleStep()) return;
      if (isAutoRulesOnly) {
        void handleSaveAutoOnly();
        return;
      }
      setStep(3);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
    else onClose();
  };

  const handleSaveAutoOnly = async () => {
    if (!canEdit || submitting) return;
    if (!validateScheduleStep()) return;
    setSubmitting(true);
    try {
      await onSaveAuto({
        enabled: autoEnabled,
        reminderDays: autoDays.length > 0 ? autoDays : [60, 30, 7],
        hour: scheduleHour,
        minute: scheduleMinute,
        meridiem: scheduleMeridiem,
        timeZone,
      });
      onToast?.(autoEnabled ? "Daily Auto-Reminder rules saved." : "Daily Auto-Reminders paused.");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleLaunchCampaign = async () => {
    if (!canSendEmails || submitting) return;
    if (!validateScheduleStep()) return;
    setSubmitting(true);
    try {
      if (repeatMode === "auto_renew" && canEdit) {
        await onSaveAuto({
          enabled: autoEnabled,
          reminderDays: autoDays.length > 0 ? autoDays : [60, 30, 7],
          hour: scheduleHour,
          minute: scheduleMinute,
          meridiem: scheduleMeridiem,
          timeZone,
        });
      }

      const scheduledIso =
        deliveryMode === "schedule" && scheduledUtcDate
          ? scheduledUtcDate.toISOString()
          : undefined;

      onConfirmSend(selectedIds, scheduledIso, {
        repeatMode,
        addFollowUp: repeatMode === "weekly" || repeatMode === "monthly" ? false : addFollowUp,
        followUpDays,
        autoStopOnUpload,
        skipRecentlyEmailed,
        timeZone,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const repeatLabel =
    repeatMode === "none"
      ? "One-time send"
      : repeatMode === "auto_renew"
        ? autoEnabled
          ? `Auto-renew (${autoDays.join(" / ")}d before expiry)`
          : "Auto-renew (Paused)"
        : repeatMode === "weekly"
          ? "Weekly until received"
          : "Monthly on this day";

  const timingShortLabel =
    deliveryMode === "now"
      ? "Send right away"
      : scheduledUtcDate
        ? formatScheduledSummary(scheduledUtcDate, timeZone)
        : `${formatShortYmd(selectedDate)} · ${Number(scheduleHour)}:${scheduleMinute} ${scheduleMeridiem}`;

  const stepHeading =
    step === 1
      ? "Choose Recipients"
      : step === 2
        ? "Schedule & Timing"
        : "Review & Send";

  const stepSubheading =
    step === 1
      ? "Pick which customers should receive an exemption certificate request."
      : step === 2
        ? "Set when emails go out, repeat rules, and buyer safeguards."
        : "Double-check your recipient list and schedule before sending.";

  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((i) => selectedSet.has(i.customer.id));

  return (
    <div
      className="remd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Reminders & Schedule"
      onClick={onClose}
    >
      <div className="remd-drawer" onClick={(e) => e.stopPropagation()}>
        {/* LEFT VERTICAL RAIL (Design 2) */}
        <aside className="remd-rail">
          <div className="remd-rail-brand">
            <span className="remd-rail-icon">
              <Calendar size={17} strokeWidth={2.1} />
            </span>
            <div className="remd-rail-brand-text">
              <h2 className="remd-rail-title">Reminders &amp; Schedule</h2>
              <span className="remd-rail-sub">Certificate outreach</span>
            </div>
          </div>

          <nav className="remd-vsteps" aria-label="Reminder steps">
            <button
              type="button"
              className={`remd-vstep ${step === 1 ? "is-active" : step > 1 ? "is-done" : ""}`}
              onClick={() => {
                setErrorMsg(null);
                setStep(1);
              }}
            >
              <span className="remd-vstep-dot">
                {step > 1 ? <Check size={12} strokeWidth={3} /> : "1"}
              </span>
              <span className="remd-vstep-copy">
                <strong>Recipients</strong>
                <small>
                  {effectiveRecipientCount} ready
                  {skipRecentlyEmailed && recentlyEmailedCount > 0
                    ? ` · ${recentlyEmailedCount} skipped`
                    : ""}
                </small>
              </span>
            </button>

            <button
              type="button"
              className={`remd-vstep ${step === 2 ? "is-active" : step > 2 ? "is-done" : ""}`}
              onClick={() => {
                if (selectedIds.length > 0 || repeatMode === "auto_renew") {
                  setErrorMsg(null);
                  setStep(2);
                }
              }}
            >
              <span className="remd-vstep-dot">
                {step > 2 ? <Check size={12} strokeWidth={3} /> : "2"}
              </span>
              <span className="remd-vstep-copy">
                <strong>Schedule &amp; Timing</strong>
                <small>
                  {deliveryMode === "now" ? "Send right away" : formatShortYmd(selectedDate)}
                </small>
              </span>
            </button>

            <button
              type="button"
              className={`remd-vstep ${step === 3 ? "is-active" : ""}`}
              onClick={() => {
                if (validateScheduleStep()) setStep(3);
              }}
            >
              <span className="remd-vstep-dot">3</span>
              <span className="remd-vstep-copy">
                <strong>Review &amp; Send</strong>
                <small>Confirm details</small>
              </span>
            </button>
          </nav>

          {/* Pinned Live Campaign Summary Card */}
          <div className="remd-summary-card">
            <div className="remd-summary-title">Campaign summary</div>
            <div className="remd-summary-row">
              <Users size={14} />
              <span>
                <strong>{effectiveRecipientCount}</strong>{" "}
                {effectiveRecipientCount === 1 ? "recipient" : "recipients"} ready
              </span>
            </div>
            {selectedStatesList.length > 0 && (
              <div className="remd-state-pills">
                {selectedStatesList.slice(0, 5).map((st) => (
                  <span key={st} className="remd-state-pill">
                    {st}
                  </span>
                ))}
                {selectedStatesList.length > 5 && (
                  <span className="remd-state-pill is-extra">
                    +{selectedStatesList.length - 5}
                  </span>
                )}
              </div>
            )}
            <div className="remd-summary-row">
              <Clock size={14} />
              <span>{timingShortLabel}</span>
            </div>
            <div className="remd-summary-row">
              <ShieldCheck size={14} />
              <span>
                {autoStopOnUpload ? "Stops on upload" : "Manual stop"} ·{" "}
                {skipRecentlyEmailed ? "7d cooldown" : "No cooldown"}
              </span>
            </div>
          </div>
        </aside>

        {/* RIGHT MAIN CANVAS */}
        <div className="remd-main">
          <div className="remd-head">
            <div className="remd-head-copy">
              <span className="remd-step-pill">Step {step} of 3</span>
              <h3 className="remd-heading">{stepHeading}</h3>
              <p className="remd-subheading">{stepSubheading}</p>
            </div>
            <button
              type="button"
              className="remd-close"
              aria-label="Close Reminders & Schedule"
              onClick={onClose}
            >
              <X size={18} strokeWidth={2.2} />
            </button>
          </div>

          <div className="remd-scroll">
            {/* STEP 1: REDESIGNED CUSTOMER SELECTION */}
            {step === 1 && (
              <div className="remd-pane" key="step-1">
                {/* Selection Status Bar */}
                <div className="remd-sel-bar">
                  <div className="remd-sel-stats">
                    <span className="remd-sel-stat is-primary">
                      <strong>{effectiveRecipientCount}</strong> ready to email
                    </span>
                    {skipRecentlyEmailed && recentlyEmailedCount > 0 && (
                      <span className="remd-sel-stat is-warn">
                        {recentlyEmailedCount} skipped (7d cooldown)
                      </span>
                    )}
                    <span className="remd-sel-stat is-subtle">
                      {selectedIds.length} of {allItems.length} selected
                    </span>
                  </div>
                  <div className="remd-sel-actions">
                    <button
                      type="button"
                      className="remd-link-btn"
                      onClick={toggleSelectAllFiltered}
                    >
                      {allFilteredSelected ? "Deselect shown" : "Select shown"}
                    </button>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        className="remd-link-btn is-subtle"
                        onClick={() => {
                          setSelectedIds([]);
                          setErrorMsg(null);
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Search + Status Filter Pills with Counts */}
                <div className="remd-search-card">
                  <div className="remd-search-input-wrap">
                    <Search size={15} className="remd-search-icon" />
                    <input
                      type="text"
                      placeholder="Search by company name, email, or state..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        className="remd-search-clear"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery("")}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="remd-filter-chips" role="group" aria-label="Filter by status">
                    {STATUS_FILTER_PILLS.map((f) => {
                      const count = statusCounts[f.id];
                      const active = statusFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          className={`remd-chip ${active ? "is-active" : ""} ${
                            count === 0 && !active ? "is-zero" : ""
                          }`}
                          onClick={() => setStatusFilter(f.id)}
                        >
                          <span>{f.label}</span>
                          <span className="remd-chip-count">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cooldown Safeguard Row */}
                <div className="remd-safeguard-strip">
                  <div className="remd-safeguard-strip-copy">
                    <strong>Skip buyers emailed in the last 7 days</strong>
                    <small>
                      {recentlyEmailedCount > 0
                        ? `${recentlyEmailedCount} selected buyer${recentlyEmailedCount === 1 ? "" : "s"} will be held back automatically.`
                        : "Prevents sending duplicate reminders within a week."}
                    </small>
                  </div>
                  <ToggleSwitch
                    checked={skipRecentlyEmailed}
                    onChange={() => {
                      setSkipRecentlyEmailed((v) => !v);
                      setErrorMsg(null);
                    }}
                    label="Skip buyers emailed in the last 7 days"
                  />
                </div>

                {/* Customer Cards List */}
                <div className="remd-recip-list">
                  {candidates.length === 0 ? (
                    <div className="remd-empty">
                      <strong>All customers are up to date</strong>
                      <span>
                        No accounts currently need a manual reminder. You can still configure your
                        Daily Auto-Reminder schedule.
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          className="remd-link-btn"
                          style={{ marginTop: "8px" }}
                          onClick={() => {
                            setRepeatMode("auto_renew");
                            setErrorMsg(null);
                            setStep(2);
                          }}
                        >
                          Configure Auto-Reminders →
                        </button>
                      )}
                    </div>
                  ) : filteredItems.length === 0 ? (
                    <div className="remd-empty">
                      <strong>No matching customers</strong>
                      <span>Try clearing your search or switching the status filter above.</span>
                    </div>
                  ) : (
                    filteredItems.map((item) => {
                      const checked = selectedSet.has(item.customer.id);
                      const isRecent =
                        item.daysSinceLastReminder !== null &&
                        item.daysSinceLastReminder !== undefined &&
                        item.daysSinceLastReminder < 7;
                      const willBeSkipped = checked && skipRecentlyEmailed && isRecent;
                      const statusMeta = getStatusMeta(item.liveStatus);

                      return (
                        <button
                          key={item.customer.id}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          className={`remd-recip-card ${checked ? "is-checked" : ""} ${
                            willBeSkipped ? "is-skipped" : ""
                          }`}
                          onClick={() => toggleRecipient(item.customer.id)}
                        >
                          <span className={`remd-check-box ${checked ? "is-checked" : ""}`}>
                            {checked && <Check size={12} strokeWidth={3} />}
                          </span>

                          <span className="remd-recip-info">
                            <span className="remd-recip-top">
                              <strong className="remd-recip-name">
                                {item.customer.companyName}
                              </strong>
                              <span className={`remd-status-tag is-${statusMeta.tone}`}>
                                {statusMeta.label}
                              </span>
                            </span>
                            <span className="remd-recip-sub">
                              <span className="remd-recip-email">
                                {item.customer.contactEmail}
                              </span>
                              <span className="remd-recip-dot" aria-hidden="true">
                                •
                              </span>
                              <span className={isRecent ? "remd-recent-note" : "remd-history-note"}>
                                {item.daysSinceLastReminder !== null &&
                                item.daysSinceLastReminder !== undefined
                                  ? item.daysSinceLastReminder === 0
                                    ? "Reminded today"
                                    : `Reminded ${item.daysSinceLastReminder}d ago`
                                  : "Not reminded yet"}
                              </span>
                            </span>
                          </span>

                          <span className="remd-recip-right">
                            {willBeSkipped && (
                              <span className="remd-skip-badge">Will skip</span>
                            )}
                            <span className="remd-state-pill">
                              {item.customer.stateCode || "US"}
                            </span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: SCHEDULE & TIMING */}
            {step === 2 && (
              <div className="remd-pane" key="step-2">
                {/* Selected Recipients Summary Strip */}
                <div className="remd-recip-strip">
                  <div className="remd-recip-strip-left">
                    <span className="remd-strip-icon">
                      <Users size={14} />
                    </span>
                    <div className="remd-strip-text">
                      <strong>
                        {effectiveRecipientCount}{" "}
                        {effectiveRecipientCount === 1 ? "recipient" : "recipients"} ready
                      </strong>
                      {skipRecentlyEmailed && recentlyEmailedCount > 0 && (
                        <small>{recentlyEmailedCount} skipped by 7d cooldown</small>
                      )}
                    </div>
                    {selectedStatesList.length > 0 && (
                      <div className="remd-state-pills is-inline">
                        {selectedStatesList.slice(0, 4).map((st) => (
                          <span key={st} className="remd-state-pill">
                            {st}
                          </span>
                        ))}
                        {selectedStatesList.length > 4 && (
                          <span className="remd-state-pill is-extra">
                            +{selectedStatesList.length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="remd-edit-btn"
                    onClick={() => setStep(1)}
                  >
                    <Pencil size={12} /> Edit list
                  </button>
                </div>

                {/* Animated Sliding Segmented Delivery Mode Toggle */}
                <div
                  className={`remd-segmented ${deliveryMode === "now" ? "is-second" : ""}`}
                  role="tablist"
                  aria-label="Delivery timing"
                >
                  <span className="remd-segmented-thumb" aria-hidden="true" />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === "schedule"}
                    className={deliveryMode === "schedule" ? "is-active" : ""}
                    onClick={() => {
                      setDeliveryMode("schedule");
                      setErrorMsg(null);
                    }}
                  >
                    <Calendar size={14} /> Schedule Later
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === "now"}
                    className={deliveryMode === "now" ? "is-active" : ""}
                    onClick={() => {
                      setDeliveryMode("now");
                      setErrorMsg(null);
                    }}
                  >
                    <Send size={14} /> Send Now
                  </button>
                </div>

                {deliveryMode === "now" ? (
                  <div className="remd-now-callout">
                    <span className="remd-now-callout-icon">
                      <Send size={16} />
                    </span>
                    <div>
                      <strong>Immediate delivery selected</strong>
                      <p>
                        Emails will go out right after you confirm on the next step. You can still
                        set follow-up rules and safeguards below.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Smart Send Presets */}
                    <div className="remd-presets">
                      <button
                        type="button"
                        className={`remd-preset ${activePreset === "tomorrow" ? "is-active" : ""}`}
                        onClick={() => applySmartPreset("tomorrow")}
                      >
                        <span className="remd-preset-head">
                          <span className="remd-preset-title">
                            <Sparkles size={13} /> Tomorrow · 9 AM
                          </span>
                          {activePreset === "tomorrow" && (
                            <span className="remd-preset-check">
                              <Check size={11} strokeWidth={3} />
                            </span>
                          )}
                        </span>
                        <small>{formatShortYmd(tomorrowYmd)}</small>
                      </button>

                      <button
                        type="button"
                        className={`remd-preset ${activePreset === "next_monday" ? "is-active" : ""}`}
                        onClick={() => applySmartPreset("next_monday")}
                      >
                        <span className="remd-preset-head">
                          <span className="remd-preset-title">
                            <Calendar size={13} /> Next Mon · 9 AM
                          </span>
                          {activePreset === "next_monday" && (
                            <span className="remd-preset-check">
                              <Check size={11} strokeWidth={3} />
                            </span>
                          )}
                        </span>
                        <small>{formatShortYmd(nextMondayYmd)}</small>
                      </button>

                      <button
                        type="button"
                        className={`remd-preset ${activePreset === "custom" ? "is-active" : ""}`}
                        onClick={() => applySmartPreset("custom")}
                      >
                        <span className="remd-preset-head">
                          <span className="remd-preset-title">
                            <Clock size={13} /> Custom time
                          </span>
                          {activePreset === "custom" && (
                            <span className="remd-preset-check">
                              <Check size={11} strokeWidth={3} />
                            </span>
                          )}
                        </span>
                        <small>
                          {formatShortYmd(selectedDate)} · {Number(scheduleHour)}:{scheduleMinute}{" "}
                          {scheduleMeridiem}
                        </small>
                      </button>
                    </div>

                    {/* Calendar + Send Time 2-Column Workspace */}
                    <div className="remd-datetime-grid">
                      <div className="remd-cal-card">
                        <div className="remd-cal-head">
                          <button
                            type="button"
                            className="remd-cal-nav"
                            aria-label="Previous month"
                            onClick={handlePrevMonth}
                          >
                            <ChevronLeft size={15} />
                          </button>
                          <strong className="remd-cal-month">
                            {MONTH_NAMES[calMonth]} {calYear}
                          </strong>
                          <button
                            type="button"
                            className="remd-cal-nav"
                            aria-label="Next month"
                            onClick={handleNextMonth}
                          >
                            <ChevronRight size={15} />
                          </button>
                        </div>

                        <div className="remd-cal-weekdays">
                          {WEEKDAYS.map((w) => (
                            <span key={w}>{w}</span>
                          ))}
                        </div>

                        <div className="remd-cal-days">
                          {calendarCells.map((cell, idx) => {
                            if (!cell) return <span key={`empty-${idx}`} />;
                            const isSelected = cell.ymd === selectedDate;
                            return (
                              <button
                                key={cell.ymd}
                                type="button"
                                disabled={cell.isPast}
                                className={`remd-cal-day ${isSelected ? "is-selected" : ""} ${
                                  cell.isToday && !isSelected ? "is-today" : ""
                                } ${cell.isPast ? "is-past" : ""}`}
                                onClick={() => {
                                  setSelectedDate(cell.ymd);
                                  setDeliveryMode("schedule");
                                  setErrorMsg(null);
                                }}
                              >
                                {cell.day}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="remd-time-card">
                        <div className="remd-time-head">
                          <label>Send time</label>
                          <span className="remd-live-clock">
                            Now: {formatCurrentTimeInZone(nowTick, timeZone)}
                          </span>
                        </div>

                        {/* Quick Time Pills */}
                        <div className="remd-quick-times">
                          {QUICK_TIME_SLOTS.map((slot) => {
                            const active =
                              Number(scheduleHour) === Number(slot.hour) &&
                              scheduleMinute === slot.minute &&
                              scheduleMeridiem === slot.meridiem;
                            return (
                              <button
                                key={slot.label}
                                type="button"
                                className={`remd-time-pill ${active ? "is-active" : ""}`}
                                onClick={() => applyQuickTime(slot)}
                              >
                                {slot.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Exact Hour : Minute + AM / PM */}
                        <div className="remd-exact-block">
                          <span className="remd-field-caption">Exact time</span>
                          <div className="remd-exact-row">
                            <select
                              aria-label="Hour"
                              value={scheduleHour}
                              onChange={(e) => {
                                setScheduleHour(e.target.value);
                                setErrorMsg(null);
                              }}
                            >
                              {SCHEDULE_HOURS.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                            <span className="remd-colon">:</span>
                            <select
                              aria-label="Minute"
                              value={scheduleMinute}
                              onChange={(e) => {
                                setScheduleMinute(e.target.value);
                                setErrorMsg(null);
                              }}
                            >
                              {SCHEDULE_MINUTES.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                            <div
                              className={`remd-ampm ${scheduleMeridiem === "PM" ? "is-pm" : ""}`}
                              role="group"
                              aria-label="AM or PM"
                            >
                              <span className="remd-ampm-thumb" aria-hidden="true" />
                              <button
                                type="button"
                                className={scheduleMeridiem === "AM" ? "is-active" : ""}
                                onClick={() => {
                                  setScheduleMeridiem("AM");
                                  setErrorMsg(null);
                                }}
                              >
                                AM
                              </button>
                              <button
                                type="button"
                                className={scheduleMeridiem === "PM" ? "is-active" : ""}
                                onClick={() => {
                                  setScheduleMeridiem("PM");
                                  setErrorMsg(null);
                                }}
                              >
                                PM
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Time Zone Selector */}
                        <div className="remd-exact-block">
                          <span className="remd-field-caption">Time zone</span>
                          <div className="remd-tz-wrap">
                            <Globe size={14} className="remd-tz-icon" />
                            <select
                              aria-label="Time Zone"
                              value={timeZone}
                              onChange={(e) => {
                                setTimeZone(e.target.value);
                                setErrorMsg(null);
                              }}
                            >
                              {US_SCHEDULE_TIMEZONES.map((tz) => (
                                <option key={tz.id} value={tz.id}>
                                  {tz.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Cadence & Safeguards Card */}
                <div className="remd-safeguards-card">
                  <div className="remd-card-label">
                    <Repeat size={14} /> Cadence &amp; Safeguards
                  </div>

                  <div className="remd-select-row">
                    <label htmlFor="remd-repeat-select">Repeat schedule</label>
                    <select
                      id="remd-repeat-select"
                      value={repeatMode}
                      onChange={(e) =>
                        setRepeatMode(e.target.value as EcmReminderRepeatMode)
                      }
                    >
                      <option value="none">Does not repeat</option>
                      <option value="auto_renew">Auto-renew before expiry</option>
                      <option value="weekly">Weekly until received</option>
                      <option value="monthly">Monthly on this day</option>
                    </select>
                  </div>

                  {repeatMode === "auto_renew" && (
                    <div className="remd-auto-box">
                      <div className="remd-auto-head">
                        <div>
                          <strong>Daily automatic reminders</strong>
                          <small>Checks expiring certificates each day at your chosen time.</small>
                        </div>
                        <ToggleSwitch
                          checked={autoEnabled}
                          onChange={() => setAutoEnabled((v) => !v)}
                          label="Daily automatic reminders"
                        />
                      </div>

                      <div className="remd-day-chips">
                        {AUTO_DAY_OPTIONS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={`remd-day-chip ${autoDays.includes(d) ? "is-active" : ""}`}
                            onClick={() => toggleAutoDay(d)}
                          >
                            {d}d before
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        className="remd-run-btn"
                        disabled={runningAutoCheck}
                        onClick={handleRunAutoNow}
                      >
                        <Play size={11} />{" "}
                        {runningAutoCheck ? "Checking now..." : "Run check now"}
                      </button>
                    </div>
                  )}

                  {repeatMode !== "weekly" && repeatMode !== "monthly" && (
                    <div className="remd-toggle-row">
                      <div className="remd-toggle-copy">
                        <strong>Add a follow-up reminder</strong>
                        <small>Sends one extra nudge if the buyer has not uploaded yet.</small>
                      </div>
                      <ToggleSwitch
                        checked={addFollowUp}
                        onChange={() => setAddFollowUp((v) => !v)}
                        label="Add a follow-up reminder"
                      />
                    </div>
                  )}

                  {addFollowUp && repeatMode !== "weekly" && repeatMode !== "monthly" && (
                    <div className="remd-select-row is-nested">
                      <label htmlFor="remd-followup-days">Follow-up timing</label>
                      <select
                        id="remd-followup-days"
                        value={followUpDays}
                        onChange={(e) => setFollowUpDays(Number(e.target.value))}
                      >
                        <option value={7}>Remind again in 7 days</option>
                        <option value={14}>Remind again in 14 days</option>
                        <option value={30}>Remind again in 30 days</option>
                      </select>
                    </div>
                  )}

                  <div className="remd-toggle-row">
                    <div className="remd-toggle-copy">
                      <strong>Auto-stop when certificate uploaded</strong>
                      <small>Cancels future follow-ups as soon as a buyer submits their form.</small>
                    </div>
                    <ToggleSwitch
                      checked={autoStopOnUpload}
                      onChange={() => setAutoStopOnUpload((v) => !v)}
                      label="Auto-stop when certificate uploaded"
                    />
                  </div>

                  <div className="remd-toggle-row">
                    <div className="remd-toggle-copy">
                      <strong>Skip buyers emailed in the last 7 days</strong>
                      <small>
                        {recentlyEmailedCount > 0
                          ? `${recentlyEmailedCount} selected buyer${recentlyEmailedCount === 1 ? " was" : "s were"} reminded recently.`
                          : "Protects buyers from getting repeat emails too soon."}
                      </small>
                    </div>
                    <ToggleSwitch
                      checked={skipRecentlyEmailed}
                      onChange={() => {
                        setSkipRecentlyEmailed((v) => !v);
                        setErrorMsg(null);
                      }}
                      label="Skip buyers emailed in the last 7 days"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: REVIEW & SEND */}
            {step === 3 && (
              <div className="remd-pane" key="step-3">
                <div className="remd-review-grid">
                  <div className="remd-review-card">
                    <span className="remd-review-k">Recipients</span>
                    <strong className="remd-review-v">
                      {effectiveRecipientCount} customer
                      {effectiveRecipientCount === 1 ? "" : "s"}
                    </strong>
                    <small>
                      Across {selectedStatesList.length} state
                      {selectedStatesList.length === 1 ? "" : "s"}
                      {skipRecentlyEmailed && recentlyEmailedCount > 0
                        ? ` · ${recentlyEmailedCount} skipped`
                        : ""}
                    </small>
                  </div>

                  <div className="remd-review-card">
                    <span className="remd-review-k">Delivery timing</span>
                    <strong className="remd-review-v">{timingShortLabel}</strong>
                    <small>{repeatLabel}</small>
                  </div>

                  <div className="remd-review-card is-wide">
                    <span className="remd-review-k">Follow-up &amp; safeguards</span>
                    <strong className="remd-review-v">
                      {repeatMode === "weekly"
                        ? "Weekly repeat (up to 4 follow-ups)"
                        : repeatMode === "monthly"
                          ? "Monthly repeat (up to 4 follow-ups)"
                          : addFollowUp
                            ? `1 follow-up after ${followUpDays} days`
                            : "No automatic follow-up"}
                    </strong>
                    <small>
                      {autoStopOnUpload ? "Stops automatically on upload" : "Manual stop"} ·{" "}
                      {skipRecentlyEmailed ? "7-day cooldown active" : "7-day cooldown off"}
                    </small>
                  </div>
                </div>

                {/* Scannable Recipient Preview */}
                <div className="remd-preview-box">
                  <div className="remd-preview-head">
                    <span>
                      <Mail size={14} /> Who will receive this email ({readyToSendItems.length})
                    </span>
                    <button
                      type="button"
                      className="remd-link-btn"
                      onClick={() => setStep(1)}
                    >
                      Edit list
                    </button>
                  </div>

                  <div className="remd-preview-list">
                    {readyToSendItems.slice(0, 6).map((item) => (
                      <div key={item.customer.id} className="remd-preview-row">
                        <div className="remd-preview-row-copy">
                          <strong>{item.customer.companyName}</strong>
                          <small>{item.customer.contactEmail}</small>
                        </div>
                        <span className="remd-state-pill">
                          {item.customer.stateCode || "US"}
                        </span>
                      </div>
                    ))}
                    {readyToSendItems.length > 6 && (
                      <div className="remd-preview-more">
                        +{readyToSendItems.length - 6} more customer
                        {readyToSendItems.length - 6 === 1 ? "" : "s"}
                      </div>
                    )}
                  </div>
                </div>

                <div className="remd-review-note">
                  <ShieldCheck size={17} />
                  <div>
                    Each buyer gets a branded request from{" "}
                    <strong>{ws.org.companyName || "your company"}</strong> with a direct upload
                    link—no buyer login needed.
                  </div>
                </div>
              </div>
            )}

            {errorMsg && <div className="remd-error">{errorMsg}</div>}
          </div>

          {/* STICKY DRAWER FOOTER */}
          <div className="remd-foot">
            <div className="remd-foot-summary">
              <strong>
                {effectiveRecipientCount}{" "}
                {effectiveRecipientCount === 1 ? "recipient" : "recipients"}
              </strong>
              <span>· {timingShortLabel}</span>
            </div>

            <div className="remd-foot-actions">
              <button type="button" className="remd-btn-back" onClick={handleBack}>
                <ArrowLeft size={14} /> {step === 1 ? "Cancel" : "Back"}
              </button>

              {step < 3 ? (
                <button
                  type="button"
                  className="remd-btn-next"
                  onClick={handleNext}
                  disabled={
                    submitting ||
                    (step === 1 && selectedIds.length === 0 && repeatMode !== "auto_renew") ||
                    (step === 2 && isAutoRulesOnly && !canEdit)
                  }
                >
                  {step === 1
                    ? "Schedule & Timing"
                    : isAutoRulesOnly
                      ? submitting
                        ? "Saving..."
                        : "Save Auto-Reminder Rules"
                      : "Review & Send"}{" "}
                  <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  className="remd-btn-next"
                  onClick={handleLaunchCampaign}
                  disabled={!canSendEmails || submitting || effectiveRecipientCount === 0}
                >
                  {submitting
                    ? "Saving..."
                    : deliveryMode === "now"
                      ? `Send ${effectiveRecipientCount} Reminder${effectiveRecipientCount === 1 ? "" : "s"}`
                      : `Schedule ${effectiveRecipientCount} Reminder${effectiveRecipientCount === 1 ? "" : "s"}`}
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
