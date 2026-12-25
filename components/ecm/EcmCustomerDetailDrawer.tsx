"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FileCheck2,
  Mail,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  ALL_US_STATES_51,
  EXEMPTION_TYPE_LABELS,
  EcmCertificate,
  EcmCustomer,
  EcmCustomerContact,
  EcmEmailLog,
  EcmExemptionType,
  EcmWorkspaceState,
  MAX_REMINDER_CC_RECIPIENTS,
  deriveReminderCcEmails,
  evaluateCustomerNexus,
  getCustomerAllStates,
  getCustomerCertificates,
  resolveCustomerReminderRecipients,
} from "@/lib/ecm/ecmTypes";
import {
  classifyCustomerCertificates,
  computeLiveCustomerStatus,
} from "@/lib/ecm/ecmValidator";
import {
  computeCustomerStateCoverage,
  evaluateMultiStateFormAcceptance,
  getStateComplianceRule,
  getStateReviewerCheatSheet,
  getStateVerifyInfo,
} from "@/lib/ecm/ecmStateRules";
import { formatAuditDetails, formatFriendlyDateTime } from "@/lib/ecm/ecmExport";
import { pickDisplayCertificate } from "@/lib/ecm/ecmDashboardInsights";
import { formatAuditAction } from "@/components/ecm/EcmDashboardSubpages";

export type CustomerDrawerTab = "details" | "review" | "certificates" | "activity" | "reminders";

const ROLE_OPTIONS = [
  "Owner",
  "Finance",
  "Tax Manager",
  "AP / Billing",
  "Controller",
  "Accounting",
  "Compliance",
  "Primary Contact",
];

const QUICK_FIX_REASONS = [
  "Missing signature",
  "Wrong form",
  "Invalid Tax ID",
  "Expired certificate",
];

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatShortDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return "—";
  const normalized = isoOrYmd.includes("T") ? isoOrYmd : `${isoOrYmd}T00:00:00`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) return isoOrYmd;
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  return `${SHORT_MONTHS[d.getMonth()]} ${dd}, ${d.getFullYear()}`;
}

function isInternalMetaMessage(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return false;
  if (!trimmed.includes('"goodFaithChecks"') && !trimmed.includes('"aiExtracted"')) {
    return false;
  }
  try {
    const parsed = JSON.parse(trimmed);
    return Boolean(
      parsed &&
        typeof parsed === "object" &&
        ("goodFaithChecks" in parsed || "aiExtracted" in parsed)
    );
  } catch {
    return false;
  }
}

function sanitizeReviewerNoteText(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || isInternalMetaMessage(trimmed)) return "";
  return trimmed;
}

function extractSavedGoodFaithChecks(cert?: EcmCertificate | null): Record<string, boolean> {
  if (!cert?.validationIssues) return {};
  for (const iss of cert.validationIssues) {
    if (iss.code === "__CHECKLIST_META__" && iss.message) {
      try {
        const parsed = JSON.parse(iss.message) as { goodFaithChecks?: Record<string, boolean> };
        if (parsed?.goodFaithChecks && typeof parsed.goodFaithChecks === "object") {
          return parsed.goodFaithChecks;
        }
      } catch {
        // Ignore malformed metadata
      }
    }
  }
  return {};
}

function extractHumanValidationIssues(cert?: EcmCertificate | null) {
  if (!cert?.validationIssues || !Array.isArray(cert.validationIssues)) return [];
  return cert.validationIssues.filter(
    (iss) =>
      iss &&
      iss.code !== "__CHECKLIST_META__" &&
      typeof iss.message === "string" &&
      iss.message.trim().length > 0 &&
      !isInternalMetaMessage(iss.message)
  );
}

function getStatusBadgeMeta(status: string): { label: string; tone: string } {
  switch (status) {
    case "valid":
      return { label: "Valid", tone: "valid" };
    case "pending_review":
      return { label: "Pending Review", tone: "pending" };
    case "expiring_soon":
      return { label: "Expiring Soon", tone: "expiring" };
    case "expired":
      return { label: "Expired", tone: "danger" };
    case "needs_fix":
      return { label: "Needs Fix", tone: "danger" };
    default:
      return { label: "Missing Certificate", tone: "danger" };
  }
}

function getFriendlyFormDisplay(customer: EcmCustomer): string {
  const certs = getCustomerCertificates(customer);
  const primaryCert = certs[0];
  const stateCode = primaryCert?.stateCode || customer.stateCode || "US";
  const stateName =
    ALL_US_STATES_51.find((s) => s.code === stateCode.toUpperCase())?.name || stateCode;
  const exType = primaryCert?.exemptionType || customer.exemptionType || "resale";
  const exLabel = EXEMPTION_TYPE_LABELS[exType]?.label || "Exemption";
  const ruleFormName = getStateComplianceRule(stateCode, exType)?.officialFormName || "";
  const formNum = (primaryCert?.formNumber || customer.expectedForm || "").trim();
  if (formNum) {
    if (
      formNum.toLowerCase().includes("certificate") ||
      formNum.toLowerCase().includes(stateName.toLowerCase())
    ) {
      return formNum;
    }
    return `${stateName} ${exLabel} Certificate (${formNum})`;
  }
  if (ruleFormName) {
    return ruleFormName.toLowerCase().includes(stateName.toLowerCase())
      ? ruleFormName
      : `${stateName} ${ruleFormName}`;
  }
  return `${stateName} ${exLabel} Certificate`;
}

export interface EcmCustomerDetailDrawerProps {
  customer: EcmCustomer | null;
  initialTab?: CustomerDrawerTab;
  ws: EcmWorkspaceState;
  canManageCustomers: boolean;
  canSendEmails: boolean;
  canReviewCerts: boolean;
  onClose: () => void;
  onEditCustomer: (customer: EcmCustomer) => void;
  onSendReminder: (
    customer: EcmCustomer,
    recipientsOverride?: {
      to: string;
      cc?: string[];
      deliveryMode?: "separate" | "cc_thread";
      customNote?: string;
    }
  ) => void;
  onCopyPortalLink: (customer: EcmCustomer) => void;
  onPreviewEmail: (log: EcmEmailLog) => void;
  onUpdateAssociatedUsers: (
    customerId: string,
    associatedUsers: EcmCustomerContact[],
    ccEmails: string[]
  ) => void;
  onApproveCertificate: (customerId: string, notes: string, certificateId?: string) => void;
  onRequestCertificateFix: (customerId: string, reason: string, certificateId?: string) => void;
  onSaveGoodFaithChecks?: (
    customer: EcmCustomer,
    cert: EcmCertificate,
    checks: Record<string, boolean>
  ) => Promise<void> | void;
  onTryMandatoryReady?: (ready: boolean) => void;
  onAddCertificate: (
    customerId: string,
    payload: {
      stateCode: string;
      coveredStates: string[];
      exemptionType: EcmExemptionType;
      formNumber: string;
      taxId: string;
      signedDate: string;
      expirationDate: string;
      autoApprove?: boolean;
    }
  ) => void;
}

export function EcmCustomerDetailDrawer({
  customer,
  initialTab = "details",
  ws,
  canManageCustomers,
  canSendEmails,
  canReviewCerts,
  onClose,
  onEditCustomer,
  onSendReminder,
  onCopyPortalLink,
  onPreviewEmail,
  onUpdateAssociatedUsers,
  onApproveCertificate,
  onRequestCertificateFix,
  onSaveGoodFaithChecks,
  onTryMandatoryReady,
  onAddCertificate,
}: EcmCustomerDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<CustomerDrawerTab>(initialTab);

  // Associated Users inline form state
  const [showAddUserForm, setShowAddUserForm] = useState(false);
  const [editingUserEmail, setEditingUserEmail] = useState<string | null>(null);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState("Finance");
  const [newUserReceivesReminders, setNewUserReceivesReminders] = useState(true);
  const [newUserAssignedStates, setNewUserAssignedStates] = useState<string[]>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [showArchivedCerts, setShowArchivedCerts] = useState(false);
  const [addUserError, setAddUserError] = useState<string | null>(null);

  // Integrated Review tab state
  const activeCerts = useMemo(
    () => (customer ? getCustomerCertificates(customer) : []),
    [customer]
  );
  const [selectedCertId, setSelectedCertId] = useState<string>("");
  const selectedCert =
    activeCerts.find((c) => c.id === selectedCertId) || activeCerts[0] || null;

  const cheatSheet = useMemo(
    () =>
      getStateReviewerCheatSheet(
        selectedCert?.stateCode || customer?.stateCode || "CA",
        selectedCert?.formNumber || customer?.expectedForm || ""
      ),
    [selectedCert?.stateCode, selectedCert?.formNumber, customer?.stateCode, customer?.expectedForm]
  );

  const [recommendedOpen, setRecommendedOpen] = useState<boolean>(false);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [reviewNotes, setReviewNotes] = useState<string>("");
  const [copiedTaxId, setCopiedTaxId] = useState<boolean>(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  // Inline "+ Add State Certificate" state
  const [showAddCertForm, setShowAddCertForm] = useState<boolean>(false);
  const [newCertState, setNewCertState] = useState<string>("CA");
  const [newCertExtraStates, setNewCertExtraStates] = useState<string>("");
  const [newCertType, setNewCertType] = useState<EcmExemptionType>("resale");
  const [newCertForm, setNewCertForm] = useState<string>("CDTFA-230");
  const [newCertTaxId, setNewCertTaxId] = useState<string>("");
  const [newCertSignedDate, setNewCertSignedDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [newCertExpiry, setNewCertExpiry] = useState<string>("");
  const [newCertAutoApprove, setNewCertAutoApprove] = useState<boolean>(false);

  // Sync tab & state when opening a customer or switching initialTab
  useEffect(() => {
    if (!customer) return;
    setActiveTab(initialTab);
    setShowAddUserForm(false);
    setNewUserName("");
    setNewUserEmail("");
    setNewUserRole("Finance");
    setNewUserReceivesReminders(true);
    setNewUserAssignedStates([]);
    setContactSearch("");
    setShowArchivedCerts(false);
    setAddUserError(null);
    setShowAddCertForm(false);
    const certs = getCustomerCertificates(customer);
    setSelectedCertId(certs[0]?.id || "");
    setNewCertState(customer.stateCode || "CA");
    setNewCertExtraStates("");
    setNewCertType(customer.exemptionType === "buyer_select" ? "resale" : customer.exemptionType);
    setNewCertForm(customer.expectedForm || "CDTFA-230");
    setNewCertTaxId("");
    setNewCertExpiry("");
    setNewCertAutoApprove(false);
  }, [customer?.id, initialTab]);

  // Hydrate saved checklist & clean notes when selected certificate changes
  useEffect(() => {
    setCheckedItems(extractSavedGoodFaithChecks(selectedCert));
    setRecommendedOpen(false);
    setReviewNotes(sanitizeReviewerNoteText(selectedCert?.reviewerNotes));
  }, [selectedCert?.id, selectedCert?.reviewStatus]);

  // Inline PDF blob preview
  useEffect(() => {
    if (!selectedCert?.fileDataUrl || selectedCert.mimeType !== "application/pdf") {
      setPdfBlobUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    if (!selectedCert.fileDataUrl.startsWith("data:")) {
      fetch(selectedCert.fileDataUrl)
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          if (cancelled) return;
          if (blob) {
            objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
            setPdfBlobUrl(objectUrl);
          } else {
            setPdfBlobUrl(selectedCert.fileDataUrl || null);
          }
        })
        .catch(() => {
          if (!cancelled) setPdfBlobUrl(selectedCert.fileDataUrl || null);
        });
      return () => {
        cancelled = true;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };
    }
    try {
      const base64 = selectedCert.fileDataUrl.split(",")[1] || "";
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      setPdfBlobUrl(objectUrl);
    } catch {
      setPdfBlobUrl(selectedCert.fileDataUrl);
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedCert?.fileDataUrl, selectedCert?.mimeType]);

  useEffect(() => {
    if (!customer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [customer, onClose]);

  const livePreviewEvals = useMemo(() => {
    const extras = newCertExtraStates
      .split(/[,;\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z]{2}$/.test(s));
    const claimed = Array.from(new Set([newCertState.toUpperCase(), ...extras]));
    return evaluateMultiStateFormAcceptance({
      formNumber: newCertForm,
      exemptionType: newCertType,
      claimedStates: claimed,
      primaryStateCode: newCertState.toUpperCase(),
    });
  }, [newCertState, newCertExtraStates, newCertForm, newCertType]);

  const activeCoverage = useMemo(
    () => (customer ? computeCustomerStateCoverage(customer) : []),
    [customer]
  );

  const classifiedCerts = useMemo(
    () => (customer ? classifyCustomerCertificates(customer) : { active: [], archived: [], all: [] }),
    [customer]
  );

  const customerAllStates = useMemo(
    () => (customer ? getCustomerAllStates(customer) : []),
    [customer]
  );

  const resolvedRecipients = useMemo(
    () => (customer ? resolveCustomerReminderRecipients(customer) : null),
    [customer]
  );

  const humanValidationIssues = useMemo(
    () => extractHumanValidationIssues(selectedCert),
    [selectedCert]
  );

  // Merge primary contact + stored associatedUsers + any ccEmails into a unified deduplicated list
  const unifiedContacts = useMemo(() => {
    if (!customer) return [] as (EcmCustomerContact & { isPrimary?: boolean })[];
    const list: (EcmCustomerContact & { isPrimary?: boolean })[] = [];
    const seenEmails = new Set<string>();

    const primaryEmail = (customer.contactEmail || "").trim();
    if (primaryEmail) {
      seenEmails.add(primaryEmail.toLowerCase());
      list.push({
        id: "primary",
        name: (customer.contactName || "").trim() || primaryEmail.split("@")[0],
        email: primaryEmail,
        role: "Primary Contact",
        receivesReminders: true,
        isPrimary: true,
      });
    }

    for (const u of customer.associatedUsers || []) {
      const em = (u.email || "").trim().toLowerCase();
      if (!em || seenEmails.has(em)) continue;
      seenEmails.add(em);
      list.push({
        ...u,
        receivesReminders: u.receivesReminders !== false,
        isPrimary: false,
      });
    }

    for (const cc of customer.ccEmails || []) {
      const em = (cc || "").trim();
      if (!em || seenEmails.has(em.toLowerCase())) continue;
      seenEmails.add(em.toLowerCase());
      const guessedName = em
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (m) => m.toUpperCase());
      list.push({
        id: `cc_${em.toLowerCase()}`,
        name: guessedName,
        email: em,
        role: "Finance",
        receivesReminders: true,
        isPrimary: false,
      });
    }

    return list;
  }, [customer]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return unifiedContacts;
    return unifiedContacts.filter((u) => {
      const statesStr = (u.assignedStates || []).join(" ").toLowerCase();
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.role || "").toLowerCase().includes(q) ||
        statesStr.includes(q)
      );
    });
  }, [unifiedContacts, contactSearch]);

  const activeCustomerEmails = useMemo(() => {
    if (!customer) return [];
    const knownEmails = new Set<string>();
    const pushEmail = (value?: string) => {
      const v = (value || "").trim().toLowerCase();
      if (v) knownEmails.add(v);
    };
    pushEmail(customer.contactEmail);
    for (const u of customer.associatedUsers || []) pushEmail(u.email);
    for (const e of customer.ccEmails || []) pushEmail(e);

    return (ws.emailLogs || [])
      .filter((log) => {
        if (log.customerId) return log.customerId === customer.id;
        const logEmail = (log.recipientEmail || "").trim().toLowerCase();
        return Boolean(logEmail) && knownEmails.has(logEmail);
      })
      .sort((a, b) => Date.parse(b.scheduledAt || b.sentAt) - Date.parse(a.scheduledAt || a.sentAt));
  }, [customer, ws.emailLogs]);

  const activeCustomerTimeline = useMemo(() => {
    if (!customer) return [];
    const items: { id: string; dateMs: number; dateLabel: string; title: string; detail: string }[] =
      [];
    const emailLower = (customer.contactEmail || "").trim().toLowerCase();
    const primaryNames = new Set<string>();
    const pushName = (v?: string) => {
      const n = (v || "").trim().toLowerCase();
      if (n) primaryNames.add(n);
    };
    pushName(customer.companyName);

    for (const ev of ws.auditEvents || []) {
      if (ev.customerId) {
        if (ev.customerId !== customer.id) continue;
      } else {
        const hay = `${ev.details || ""} ${ev.actor || ""}`.toLowerCase();
        const matchesEmail = Boolean(emailLower) && hay.includes(emailLower);
        const matchesExactName = [...primaryNames].some((n) =>
          new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(hay)
        );
        if (!matchesEmail && !matchesExactName) continue;
      }

      const meta = formatAuditAction(ev.action);
      const ts = Date.parse(ev.createdAt);
      items.push({
        id: `aud-${ev.id}`,
        dateMs: Number.isFinite(ts) ? ts : 0,
        dateLabel: formatShortDate(ev.createdAt),
        title: meta.label,
        detail: formatAuditDetails(ev.action, ev.details),
      });
    }

    for (const log of activeCustomerEmails) {
      const iso = log.scheduledAt || log.sentAt;
      const ts = Date.parse(iso);
      const isAlreadyLogged = items.some(
        (x) => Math.abs(x.dateMs - ts) < 60000 && x.title.toLowerCase().includes("remind")
      );
      if (!isAlreadyLogged) {
        const title =
          log.emailType === "initial_request"
            ? "Request sent"
            : log.emailType === "fix_requested"
            ? "Fix requested"
            : log.emailType === "approved_confirmation"
            ? "Approval confirmation sent"
            : "Reminder sent";
        items.push({
          id: `mail-${log.id}`,
          dateMs: Number.isFinite(ts) ? ts : 0,
          dateLabel: formatShortDate(iso),
          title,
          detail: log.subject || `Email sent to ${log.recipientEmail}.`,
        });
      }
    }

    const createdMs = Date.parse(customer.createdAt || "");
    const hasAdded = items.some((x) => x.title.toLowerCase().includes("added"));
    if (!hasAdded) {
      items.push({
        id: `created-${customer.id}`,
        dateMs: Number.isFinite(createdMs) ? createdMs : Date.now() - 86400000,
        dateLabel: formatShortDate(customer.createdAt),
        title: "Customer added",
        detail: `Added ${customer.companyName} (${customer.stateCode}) to exemption tracker.`,
      });
    }

    const liveStatus = computeLiveCustomerStatus(customer);
    const badge = getStatusBadgeMeta(liveStatus);
    if (items.length < 2) {
      items.push({
        id: `status-${customer.id}`,
        dateMs: (Number.isFinite(createdMs) ? createdMs : Date.now()) - 1000,
        dateLabel: formatShortDate(customer.updatedAt || customer.createdAt),
        title: "Status updated",
        detail: `Current compliance status is ${badge.label}.`,
      });
    }

    return items.sort((a, b) => b.dateMs - a.dateMs);
  }, [customer, ws.auditEvents, activeCustomerEmails]);

  if (!customer) return null;

  const activeStatusMeta = getStatusBadgeMeta(computeLiveCustomerStatus(customer));
  const hasPendingCert = activeCerts.some((c) => c.reviewStatus === "pending_review");
  const headlineCert = pickDisplayCertificate(customer).certificate;
  const primaryExpirationDisplay =
    !headlineCert
      ? "—"
      : headlineCert.expirationDate
      ? formatShortDate(headlineCert.expirationDate)
      : "Blanket (No Expiry)";
  const nx = evaluateCustomerNexus(customer, ws.nexusStates);

  const mandatoryTotal = cheatSheet.mandatoryChecks.length;
  const mandatoryDoneCount = cheatSheet.mandatoryChecks.filter((it) =>
    Boolean(checkedItems[it.id])
  ).length;
  const remainingMandatoryCount = Math.max(0, mandatoryTotal - mandatoryDoneCount);
  const allMandatoryChecked =
    !selectedCert ||
    selectedCert.reviewStatus === "approved" ||
    mandatoryDoneCount >= mandatoryTotal;

  const verifyInfo = getStateVerifyInfo(selectedCert?.stateCode || customer.stateCode);
  const isReviewDecisionDockActive =
    activeTab === "review" && Boolean(selectedCert) && canReviewCerts;

  const handleToggleChecklistItem = (itemId: string, nextVal: boolean) => {
    const nextChecks = { ...checkedItems, [itemId]: nextVal };
    setCheckedItems(nextChecks);
    const nextDone = cheatSheet.mandatoryChecks.filter((it) => Boolean(nextChecks[it.id])).length;
    onTryMandatoryReady?.(nextDone >= cheatSheet.mandatoryChecks.length);
    if (selectedCert && onSaveGoodFaithChecks) {
      void onSaveGoodFaithChecks(customer, selectedCert, nextChecks);
    }
  };

  const handleToggleQuickFixReason = (reason: string) => {
    setReviewNotes((prev) => {
      const current = prev.trim();
      if (!current) return `${reason}.`;
      const lower = current.toLowerCase();
      if (lower.includes(reason.toLowerCase())) {
        const cleaned = current
          .replace(new RegExp(`\\s*${reason.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.?`, "i"), "")
          .replace(/^[\s,;•-]+|[\s,;•-]+$/g, "")
          .trim();
        return cleaned;
      }
      const sep = /[.!?]$/.test(current) ? " " : "; ";
      return `${current}${sep}${reason}.`;
    });
  };

  const handleTriggerApprove = () => {
    if (!selectedCert || !allMandatoryChecked) return;
    const auditSuffix = `[Checklist verified: ${mandatoryDoneCount}/${mandatoryTotal} mandatory checks completed]`;
    const cleanNote = reviewNotes.trim();
    const fullNote = cleanNote ? `${cleanNote} ${auditSuffix}` : auditSuffix;
    onApproveCertificate(customer.id, fullNote, selectedCert.id);
  };

  const handleTriggerRequestFix = () => {
    if (!selectedCert) return;
    const reason = reviewNotes.trim() || "Please upload a corrected exemption certificate.";
    onRequestCertificateFix(customer.id, reason, selectedCert.id);
  };

  const handleOpenReviewTab = (openAddFormIfMissing = false) => {
    setActiveTab("review");
    if (openAddFormIfMissing && activeCerts.length === 0) {
      setShowAddCertForm(true);
    }
  };

  const toStoredContacts = (
    contacts: Array<EcmCustomerContact & { isPrimary?: boolean }>
  ): EcmCustomerContact[] =>
    contacts
      .filter((u) => !u.isPrimary)
      .map(({ id, name, email, role, receivesReminders, assignedStates, source, addedAt }) => ({
        id,
        name,
        email,
        role,
        receivesReminders: receivesReminders !== false,
        ...(assignedStates && assignedStates.length > 0 ? { assignedStates } : {}),
        ...(source ? { source } : {}),
        ...(addedAt ? { addedAt } : {}),
      }));

  const handleStartEditUser = (u: EcmCustomerContact) => {
    setEditingUserEmail(u.email.toLowerCase());
    setNewUserName(u.name);
    setNewUserEmail(u.email);
    setNewUserRole(u.role || "Finance");
    setNewUserReceivesReminders(u.receivesReminders !== false);
    setNewUserAssignedStates(u.assignedStates || []);
    setAddUserError(null);
    setShowAddUserForm(true);
  };

  const handleToggleContactReminder = (emailToToggle: string) => {
    if (!canManageCustomers) return;
    const targetLower = emailToToggle.toLowerCase();
    const nextExtra = toStoredContacts(unifiedContacts).map((u) =>
      u.email.toLowerCase() === targetLower
        ? { ...u, receivesReminders: u.receivesReminders === false }
        : u
    );
    const nextCc = deriveReminderCcEmails(nextExtra, customer.contactEmail);
    onUpdateAssociatedUsers(customer.id, nextExtra, nextCc);
  };

  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddUserError(null);
    const trimmedName = newUserName.trim();
    const trimmedEmail = newUserEmail.trim().toLowerCase();
    if (!trimmedName) {
      setAddUserError("Enter the contact's name.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAddUserError("Enter a valid email address.");
      return;
    }
    const isDuplicate = unifiedContacts.some(
      (u) =>
        u.email.toLowerCase() === trimmedEmail &&
        (!editingUserEmail || u.email.toLowerCase() !== editingUserEmail)
    );
    if (isDuplicate) {
      setAddUserError("That email is already listed for this business.");
      return;
    }

    const existingExtra = toStoredContacts(unifiedContacts);
    const cleanStates = newUserAssignedStates.length > 0 ? newUserAssignedStates : undefined;
    const nextExtra: EcmCustomerContact[] = editingUserEmail
      ? existingExtra.map((u) =>
          u.email.toLowerCase() === editingUserEmail
            ? {
                ...u,
                name: trimmedName,
                email: trimmedEmail,
                role: newUserRole.trim() || "Finance",
                receivesReminders: newUserReceivesReminders,
                assignedStates: cleanStates,
              }
            : u
        )
      : [
          ...existingExtra,
          {
            id: `usr_${Date.now()}`,
            name: trimmedName,
            email: trimmedEmail,
            role: newUserRole.trim() || "Finance",
            receivesReminders: newUserReceivesReminders,
            ...(cleanStates ? { assignedStates: cleanStates } : {}),
            source: "manual",
            addedAt: new Date().toISOString(),
          },
        ];
    const nextCc = deriveReminderCcEmails(nextExtra, customer.contactEmail);
    onUpdateAssociatedUsers(customer.id, nextExtra, nextCc);
    setEditingUserEmail(null);
    setNewUserName("");
    setNewUserEmail("");
    setNewUserRole("Finance");
    setNewUserReceivesReminders(true);
    setNewUserAssignedStates([]);
    setShowAddUserForm(false);
  };

  const handleRemoveUser = (nameToRemove: string, emailToRemove: string) => {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(`Remove ${nameToRemove} (${emailToRemove}) from ${customer.companyName}?`);
      if (!confirmed) return;
    }
    const targetLower = emailToRemove.toLowerCase();
    const nextExtra = toStoredContacts(
      unifiedContacts.filter((u) => u.isPrimary || u.email.toLowerCase() !== targetLower)
    );
    const nextCc = deriveReminderCcEmails(nextExtra, customer.contactEmail);
    onUpdateAssociatedUsers(customer.id, nextExtra, nextCc);
  };

  const handleAddCertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extras = newCertExtraStates
      .split(/[,;\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z]{2}$/.test(s));
    const coveredStates = Array.from(new Set([newCertState.toUpperCase(), ...extras]));
    onAddCertificate(customer.id, {
      stateCode: newCertState.toUpperCase(),
      coveredStates,
      exemptionType: newCertType,
      formNumber: newCertForm.trim() || "Exemption Certificate",
      taxId: newCertTaxId.trim(),
      signedDate: newCertSignedDate || new Date().toISOString().slice(0, 10),
      expirationDate: newCertExpiry.trim(),
      autoApprove: newCertAutoApprove,
    });
    setShowAddCertForm(false);
    setNewCertTaxId("");
    setNewCertExtraStates("");
  };

  const scoreValue = Math.max(0, Math.min(100, Math.round(selectedCert?.validationScore ?? 0)));
  const scoreRadius = 32;
  const scoreCircumference = 2 * Math.PI * scoreRadius;
  const scoreOffset = scoreCircumference - (scoreValue / 100) * scoreCircumference;
  const scoreTone =
    scoreValue >= 85 ? "high" : scoreValue >= 65 ? "medium" : "low";
  const scoreLabel =
    scoreValue >= 85 ? "Strong match" : scoreValue >= 65 ? "Review closely" : "Needs attention";

  return (
    <div
      className="ecm2-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${customer.companyName} Details`}
      onClick={onClose}
    >
      <aside className="ecm2-drawer-panel ecm2-bento-drawer" onClick={(e) => e.stopPropagation()}>
        {/* Modular Header */}
        <div className="ecm2-drawer-header">
          <div className="ecm2-drawer-header-top">
            <div style={{ minWidth: 0 }}>
              <h2 className="ecm2-drawer-title">{customer.companyName}</h2>
              <div className="ecm2-drawer-badges">
                <span className="ecm2-drawer-code-pill">
                  {customer.customerCode || `CUS-${customer.id.replace(/\D/g, "").slice(0, 4) || "2016"}`}
                </span>
                <span className="ecm2-drawer-state-chip">{customer.stateCode || "US"}</span>
                <span className={`ecm2-cust-status-badge tone-${activeStatusMeta.tone}`}>
                  {activeStatusMeta.label}
                </span>
              </div>
            </div>
            <div className="ecm2-drawer-header-actions">
              {canManageCustomers && (
                <button
                  type="button"
                  className="ecm2-drawer-edit-link"
                  title="Edit customer details"
                  aria-label="Edit customer"
                  onClick={() => onEditCustomer(customer)}
                >
                  Edit
                </button>
              )}
              <button
                type="button"
                className="ecm2-drawer-square-btn"
                title="Close details"
                aria-label="Close customer details"
                onClick={onClose}
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Direction 5 Pill Navigation Tabs */}
          <div className="ecm2-drawer-tabs ecm2-pill-tabs" role="tablist">
            {[
              { id: "details", label: "Overview" },
              { id: "certificates", label: "Certificates" },
              { id: "review", label: "Review", badge: hasPendingCert },
              { id: "activity", label: "Activity" },
              { id: "reminders", label: "Reminders" },
            ].map((t) => {
              const isAct = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  className={`ecm2-drawer-tab ecm2-pill-tab ${isAct ? "is-active" : ""}`}
                  onClick={() => setActiveTab(t.id as CustomerDrawerTab)}
                >
                  <span>{t.label}</span>
                  {t.badge && <span className="ecm2-drawer-tab-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="ecm2-drawer-body ecm2-bento-body">
          {activeTab === "details" && (() => {
            const liveSt = computeLiveCustomerStatus(customer);
            const stateName =
              ALL_US_STATES_51.find((s) => s.code === (customer.stateCode || "").toUpperCase())?.name ||
              customer.stateCode ||
              "this state";
            const showAlert =
              liveSt === "missing" ||
              liveSt === "expired" ||
              liveSt === "needs_fix" ||
              liveSt === "expiring_soon";
            const alertTitle =
              liveSt === "missing"
                ? `Certificate required for ${stateName} sales`
                : liveSt === "expired"
                ? `Certificate expired for ${stateName} sales`
                : liveSt === "needs_fix"
                ? `Certificate correction needed for ${stateName}`
                : `Certificate expiring soon for ${stateName}`;
            const alertSub =
              liveSt === "missing"
                ? nx.status === "in_nexus"
                  ? "This customer is in nexus and has no valid certificate on file."
                  : "No valid exemption certificate is currently on file for this customer."
                : liveSt === "expired"
                ? "The certificate on file has expired. Request a renewed form to keep your records current."
                : liveSt === "needs_fix"
                ? "The submitted certificate has issues that need to be corrected before approval."
                : "Send a renewal reminder before this certificate expires.";
            return (
              <div className="ecm2-drawer-tab-pane">
                {showAlert && (
                  <div className={`ecm2-drawer-alert-banner ${liveSt === "expiring_soon" ? "is-warn" : ""}`}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ecm2-drawer-alert-title">{alertTitle}</div>
                      <div className="ecm2-drawer-alert-sub">{alertSub}</div>
                    </div>
                    <div className="ecm2-drawer-alert-actions">
                      {canSendEmails && (
                        <button
                          type="button"
                          className="ecm2-drawer-footer-btn primary"
                          style={{ height: "34px", padding: "0 13px", fontSize: "12.5px" }}
                          onClick={() => onSendReminder(customer)}
                        >
                          Request
                        </button>
                      )}
                      {(canManageCustomers || canReviewCerts) && (
                        <button
                          type="button"
                          className="ecm2-drawer-footer-btn secondary"
                          style={{ height: "34px", padding: "0 13px", fontSize: "12.5px" }}
                          onClick={() => handleOpenReviewTab(true)}
                        >
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Business Information Bento Card */}
                <section className="ecm2-bento-card">
                  <h3 className="ecm2-drawer-section-title">Business information</h3>
                  <div className="ecm2-drawer-kv-list">
                    <div className="ecm2-drawer-kv-row">
                      <span className="ecm2-drawer-kv-label">Business</span>
                      <span className="ecm2-drawer-kv-val" style={{ fontWeight: 600 }}>
                        {customer.companyName}
                      </span>
                    </div>
                    <div className="ecm2-drawer-kv-row">
                      <span className="ecm2-drawer-kv-label">Form type</span>
                      <span className="ecm2-drawer-kv-val">{getFriendlyFormDisplay(customer)}</span>
                    </div>
                    <div className="ecm2-drawer-kv-row">
                      <span className="ecm2-drawer-kv-label">Primary email</span>
                      <span className="ecm2-drawer-kv-val">{customer.contactEmail || "—"}</span>
                    </div>
                    <div className="ecm2-drawer-kv-row">
                      <span className="ecm2-drawer-kv-label">Expiration</span>
                      <span className="ecm2-drawer-kv-val">
                        {activeCerts.length === 0 ? "Not on file" : primaryExpirationDisplay}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Compliance Status Bento Card */}
                <section className="ecm2-bento-card">
                  <h3 className="ecm2-drawer-section-title">Compliance status</h3>
                  <div className="ecm2-drawer-compliance-grid">
                    <div className="ecm2-drawer-compliance-cell">
                      <span className="ecm2-drawer-compliance-label">Status</span>
                      <span className={`ecm2-cust-status-badge tone-${activeStatusMeta.tone}`}>
                        {activeStatusMeta.label}
                      </span>
                    </div>
                    <div className="ecm2-drawer-compliance-cell">
                      <span className="ecm2-drawer-compliance-label">Nexus</span>
                      <span className="ecm2-cust-nexus-pill">
                        {nx.status === "in_nexus"
                          ? "In-Nexus"
                          : nx.status === "no_sales_tax"
                          ? "No Sales Tax"
                          : "Out-of-Nexus"}
                      </span>
                    </div>
                    <div className="ecm2-drawer-compliance-cell">
                      <span className="ecm2-drawer-compliance-label">Jurisdiction</span>
                      <strong style={{ fontSize: "13px", color: "#17231d" }}>{stateName}</strong>
                    </div>
                    <div className="ecm2-drawer-compliance-cell">
                      <span className="ecm2-drawer-compliance-label">Tag</span>
                      {customer.labels && customer.labels.length > 0 ? (
                        <span className="ecm2-drawer-role-pill">{customer.labels[0]}</span>
                      ) : (
                        <span style={{ fontSize: "12.5px", color: "#7a8a81" }}>—</span>
                      )}
                    </div>
                  </div>

                  {activeCoverage.length > 0 && (
                    <div className="ecm2-drawer-coverage-card" style={{ marginTop: "12px" }}>
                      <span className="ecm2-drawer-info-label">
                        State Coverage ({activeCoverage.length} {activeCoverage.length === 1 ? "state" : "states"} · {classifiedCerts.active.length} active {classifiedCerts.active.length === 1 ? "cert" : "certs"})
                      </span>
                      <div className="ecm2-drawer-pill-row">
                        {activeCoverage.map((cov) => {
                          const covLabel =
                            cov.status === "valid"
                              ? "Valid"
                              : cov.status === "conditional"
                              ? "Conditional"
                              : cov.status === "not_accepted"
                              ? "Not accepted"
                              : "Missing";
                          return (
                            <span
                              key={cov.stateCode}
                              className={`ecm2-cust-cov-pill cov-${cov.status}`}
                              title={cov.reason}
                            >
                              {cov.stateCode} · {covLabel}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {customer.internalNotes && (
                    <div className="ecm2-drawer-notes-card" style={{ marginTop: "12px" }}>
                      <span className="ecm2-drawer-info-label">Internal Notes</span>
                      <p className="ecm2-drawer-notes-text">{customer.internalNotes}</p>
                    </div>
                  )}
                </section>

                {/* Associated Users Bento Card */}
                {(() => {
                  const reminderOnCount = unifiedContacts.filter(
                    (u) => u.isPrimary || u.receivesReminders !== false
                  ).length;
                  const secondaryReminderOnCount = Math.max(0, reminderOnCount - 1);
                  return (
                    <section className="ecm2-bento-card">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <h3 className="ecm2-drawer-section-title" style={{ margin: 0 }}>
                            Associated users ({unifiedContacts.length})
                          </h3>
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 600,
                              padding: "2px 8px",
                              borderRadius: "999px",
                              background: "#eaf2ec",
                              color: "#23533b",
                            }}
                          >
                            {reminderOnCount} receive reminders
                          </span>
                        </div>
                        {canManageCustomers && (
                          <button
                            type="button"
                            className="ecm2-drawer-edit-link"
                            style={{ color: "#1b4332", fontWeight: 650 }}
                            onClick={() => {
                              setEditingUserEmail(null);
                              setNewUserName("");
                              setNewUserEmail("");
                              setNewUserRole("Finance");
                              setNewUserReceivesReminders(secondaryReminderOnCount < 3);
                              setNewUserAssignedStates([]);
                              setShowAddUserForm((v) => !v);
                              setAddUserError(null);
                            }}
                          >
                            + Add user
                          </button>
                        )}
                      </div>

                      {secondaryReminderOnCount > MAX_REMINDER_CC_RECIPIENTS && (
                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "#7c5816",
                            background: "#fdf6e7",
                            border: "1px solid #eed9a8",
                            borderRadius: "8px",
                            padding: "6px 10px",
                            marginBottom: "8px",
                          }}
                        >
                          Up to {MAX_REMINDER_CC_RECIPIENTS} CC contacts are included per reminder email to keep delivery reliable. Pause extra contacts or assign specific states to focus reminders.
                        </div>
                      )}

                      {showAddUserForm && (
                        <form className="ecm2-assoc-form" onSubmit={handleAddUserSubmit} style={{ marginBottom: "10px" }}>
                          <div className="ecm2-assoc-form-grid">
                            <input
                              type="text"
                              placeholder="Full name (e.g. Lisa Park)"
                              value={newUserName}
                              onChange={(e) => setNewUserName(e.target.value)}
                            />
                            <input
                              type="email"
                              placeholder="Email (e.g. lisa@company.com)"
                              value={newUserEmail}
                              onChange={(e) => setNewUserEmail(e.target.value)}
                            />
                            <select
                              value={newUserRole}
                              onChange={(e) => setNewUserRole(e.target.value)}
                              aria-label="User role"
                            >
                              {ROLE_OPTIONS.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
                            <label style={{ display: "inline-flex", alignItems: "center", gap: "7px", fontSize: "12px", color: "#1f2e26", cursor: "pointer" }}>
                              <input
                                type="checkbox"
                                checked={newUserReceivesReminders}
                                onChange={(e) => setNewUserReceivesReminders(e.target.checked)}
                              />
                              <span>Include on automatic &amp; renewal reminder emails</span>
                            </label>

                            {customerAllStates.length > 1 && (
                              <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                                <span style={{ fontSize: "11px", fontWeight: 600, color: "#516058" }}>
                                  Assigned states (leave unselected for all states):
                                </span>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                                  {customerAllStates.map((st) => {
                                    const active = newUserAssignedStates.includes(st);
                                    return (
                                      <button
                                        key={st}
                                        type="button"
                                        onClick={() =>
                                          setNewUserAssignedStates((prev) =>
                                            prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                                          )
                                        }
                                        style={{
                                          fontSize: "11px",
                                          fontWeight: 600,
                                          padding: "2px 8px",
                                          borderRadius: "999px",
                                          border: active ? "1px solid #1b4332" : "1px solid #d5ddd6",
                                          background: active ? "#1b4332" : "#ffffff",
                                          color: active ? "#ffffff" : "#3a4a41",
                                          cursor: "pointer",
                                        }}
                                      >
                                        {st}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>

                          {addUserError && <div className="ecm2-assoc-err">{addUserError}</div>}
                          <div className="ecm2-assoc-form-acts">
                            <button
                              type="button"
                              className="ecm2-assoc-cancel"
                              onClick={() => {
                                setEditingUserEmail(null);
                                setShowAddUserForm(false);
                              }}
                            >
                              Cancel
                            </button>
                            <button type="submit" className="ecm2-assoc-save">
                              {editingUserEmail ? "Update User" : "Save User"}
                            </button>
                          </div>
                        </form>
                      )}

                      {unifiedContacts.length >= 4 && (
                        <div style={{ position: "relative", marginBottom: "8px" }}>
                          <Search
                            size={13}
                            color="#6e7e75"
                            style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
                          />
                          <input
                            type="text"
                            value={contactSearch}
                            onChange={(e) => setContactSearch(e.target.value)}
                            placeholder={`Search ${unifiedContacts.length} contacts by name, email, role, or state…`}
                            style={{
                              width: "100%",
                              padding: "7px 10px 7px 30px",
                              fontSize: "12px",
                              borderRadius: "8px",
                              border: "1px solid #dce3dc",
                              background: "#fbfcf9",
                              color: "#17231d",
                              outline: "none",
                            }}
                          />
                        </div>
                      )}

                      <div
                        className="ecm2-drawer-users-card"
                        style={{ maxHeight: "290px", overflowY: "auto" }}
                      >
                        <div className="ecm2-drawer-users-head" style={{ position: "sticky", top: 0, zIndex: 1, background: "#f5f7f1" }}>
                          <span>User</span>
                          <span>Email &amp; Scope</span>
                          <span>Reminders</span>
                        </div>
                        {filteredContacts.length === 0 ? (
                          <div style={{ padding: "14px", fontSize: "12px", color: "#6e7e75", textAlign: "center" }}>
                            No contacts match &ldquo;{contactSearch}&rdquo;.
                          </div>
                        ) : (
                          filteredContacts.map((u) => {
                            const remOn = u.isPrimary || u.receivesReminders !== false;
                            return (
                              <div key={u.id} className="ecm2-drawer-users-row">
                                <div style={{ minWidth: 0 }}>
                                  <div
                                    style={{
                                      fontWeight: 600,
                                      color: "#17231d",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "5px",
                                    }}
                                    title={u.name}
                                  >
                                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}</span>
                                    {u.source === "portal_upload" && (
                                      <span
                                        title="Added automatically from buyer portal submission"
                                        style={{
                                          fontSize: "9.5px",
                                          fontWeight: 700,
                                          padding: "1px 5px",
                                          borderRadius: "4px",
                                          background: "#eef4ef",
                                          color: "#2d6a4f",
                                          flexShrink: 0,
                                        }}
                                      >
                                        Portal
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: "11px", color: "#6e7e75", marginTop: "1px" }}>
                                    {u.role}
                                  </div>
                                </div>

                                <div style={{ minWidth: 0 }}>
                                  <div
                                    style={{
                                      color: "#516058",
                                      fontSize: "12px",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                    title={u.email}
                                  >
                                    {u.email}
                                  </div>
                                  {!u.isPrimary && (
                                    <div style={{ fontSize: "10.5px", color: "#6e7e75", marginTop: "1px" }}>
                                      {u.assignedStates && u.assignedStates.length > 0
                                        ? `States: ${u.assignedStates.join(", ")}`
                                        : "All states"}
                                    </div>
                                  )}
                                </div>

                                <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", justifyContent: "flex-end" }}>
                                  {u.isPrimary ? (
                                    <span className="ecm2-drawer-role-pill" style={{ background: "#eaf2ec", color: "#23533b" }}>
                                      Primary
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canManageCustomers}
                                      onClick={() => handleToggleContactReminder(u.email)}
                                      title={remOn ? "Click to pause reminders for this contact" : "Click to include this contact on reminders"}
                                      style={{
                                        fontSize: "10.5px",
                                        fontWeight: 600,
                                        padding: "2px 7px",
                                        borderRadius: "999px",
                                        border: remOn ? "1px solid #b9d7c3" : "1px solid #d9dfe0",
                                        background: remOn ? "#eaf4ed" : "#f3f5f4",
                                        color: remOn ? "#1f5939" : "#64746b",
                                        cursor: canManageCustomers ? "pointer" : "default",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {remOn ? "On" : "Paused"}
                                    </button>
                                  )}
                                  {!u.isPrimary && canManageCustomers && (
                                    <>
                                      <button
                                        type="button"
                                        className="ecm2-drawer-del-btn"
                                        title={`Edit ${u.name}`}
                                        aria-label={`Edit ${u.name}`}
                                        onClick={() => handleStartEditUser(u)}
                                      >
                                        <Pencil size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        className="ecm2-drawer-del-btn"
                                        title={`Remove ${u.name}`}
                                        aria-label={`Remove ${u.name}`}
                                        onClick={() => handleRemoveUser(u.name, u.email)}
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  );
                })()}

                {/* Recent Activity Bento Card */}
                <section className="ecm2-bento-card">
                  <h3 className="ecm2-drawer-section-title">Recent activity</h3>
                  <div className="ecm2-drawer-mini-timeline">
                    {activeCustomerTimeline.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="ecm2-drawer-mini-tl-item">
                        <strong style={{ color: "#17231d", fontWeight: 600 }}>{ev.title}</strong>
                        <span style={{ color: "#6e7e75", fontSize: "12.5px", flexShrink: 0 }}>
                          {ev.dateLabel}
                        </span>
                      </div>
                    ))}
                    {activeCustomerEmails.length === 0 && (
                      <div className="ecm2-drawer-mini-tl-item">
                        <strong style={{ color: "#516058", fontWeight: 500 }}>
                          Certificate request not yet sent
                        </strong>
                        <span style={{ color: "#6e7e75", fontSize: "12.5px" }}>—</span>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            );
          })()}

          {activeTab === "review" && (
            <div className="ecm2-rev-wrap ecm2-drawer-tab-pane">
              {/* Top Multi-Certificate Switcher + Add State Cert Button */}
              <div className="ecm2-rev-cert-bar">
                <div className="ecm2-rev-cert-tabs">
                  {activeCerts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`ecm2-rev-cert-tab ${selectedCert?.id === c.id ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedCertId(c.id);
                        setShowAddCertForm(false);
                      }}
                    >
                      <span>{c.stateCode}</span>
                      <span>· {c.formNumber || "Cert"}</span>
                    </button>
                  ))}
                </div>
                {canManageCustomers && (
                  <button
                    type="button"
                    className="ecm2-assoc-add-btn"
                    onClick={() => setShowAddCertForm((v) => !v)}
                  >
                    <Plus size={13} /> Add State Cert
                  </button>
                )}
              </div>

              {/* Inline + Add State Certificate Form */}
              {showAddCertForm && (
                <form className="ecm2-bento-card ecm2-rev-add-card" onSubmit={handleAddCertSubmit}>
                  <div className="ecm2-rev-add-head">
                    <strong>Add State / Multi-State Certificate</strong>
                    <button
                      type="button"
                      className="ecm2-cust-inline-edit-link"
                      onClick={() => setShowAddCertForm(false)}
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="ecm2-rev-add-grid">
                    <label>
                      <span>Primary State</span>
                      <select
                        value={newCertState}
                        onChange={(e) => setNewCertState(e.target.value)}
                      >
                        {ALL_US_STATES_51.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.code} — {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Extra States (optional)</span>
                      <input
                        type="text"
                        placeholder="e.g. TX, WA, OH"
                        value={newCertExtraStates}
                        onChange={(e) => setNewCertExtraStates(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Exemption Type</span>
                      <select
                        value={newCertType}
                        onChange={(e) => setNewCertType(e.target.value as EcmExemptionType)}
                      >
                        <option value="resale">Resale</option>
                        <option value="nonprofit">Nonprofit</option>
                        <option value="government">Government</option>
                        <option value="manufacturing">Manufacturing</option>
                        <option value="rd_software">R&amp;D / Software</option>
                        <option value="direct_pay">Direct Pay</option>
                      </select>
                    </label>
                    <label>
                      <span>Form Number</span>
                      <input
                        type="text"
                        placeholder="CDTFA-230, SSTGB F0003, MTC"
                        value={newCertForm}
                        onChange={(e) => setNewCertForm(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      <span>Tax ID / Permit No.</span>
                      <input
                        type="text"
                        placeholder="Permit / Seller ID"
                        value={newCertTaxId}
                        onChange={(e) => setNewCertTaxId(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Signed Date</span>
                      <input
                        type="date"
                        value={newCertSignedDate}
                        onChange={(e) => setNewCertSignedDate(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Expiration (blank = Blanket)</span>
                      <input
                        type="date"
                        value={newCertExpiry}
                        onChange={(e) => setNewCertExpiry(e.target.value)}
                      />
                    </label>
                    <label className="ecm2-rev-check-inline">
                      <input
                        type="checkbox"
                        checked={newCertAutoApprove}
                        onChange={(e) => setNewCertAutoApprove(e.target.checked)}
                      />
                      <span>Mark Approved immediately</span>
                    </label>
                  </div>

                  {livePreviewEvals.length > 0 && (
                    <div className="ecm2-rev-eval-pills">
                      {livePreviewEvals.map((ev) => (
                        <span
                          key={ev.stateCode}
                          className={`ecm2-cust-cov-pill cov-${
                            ev.status === "accepted"
                              ? "valid"
                              : ev.status === "conditional"
                              ? "conditional"
                              : "not_accepted"
                          }`}
                          title={ev.reason}
                        >
                          {ev.stateCode}:{" "}
                          {ev.status === "accepted"
                            ? "Accepted"
                            : ev.status === "conditional"
                            ? "Conditional"
                            : "Not Accepted"}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="ecm2-assoc-form-acts">
                    <button type="submit" className="ecm2-assoc-save">
                      Save Certificate
                    </button>
                  </div>
                </form>
              )}

              {!selectedCert ? (
                <div className="ecm2-bento-card ecm2-cust-certs-empty">
                  <FileCheck2 size={28} color="#7c8b7f" />
                  <strong>No certificate uploaded yet</strong>
                  <p>
                    Add a certificate record directly above, send a request email to{" "}
                    {customer.companyName}, or copy their one-click buyer upload link.
                  </p>
                  <div className="ecm2-cust-detail-cta-row" style={{ width: "100%" }}>
                    <button
                      type="button"
                      className="ecm2-drawer-footer-btn secondary"
                      onClick={() => onCopyPortalLink(customer)}
                    >
                      <Copy size={15} /> Copy Portal Link
                    </button>
                    <button
                      type="button"
                      className="ecm2-drawer-footer-btn primary"
                      disabled={!canSendEmails}
                      onClick={() => onSendReminder(customer)}
                    >
                      <Mail size={15} /> Send Request Email
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ecm2-step-flow">
                  {/* STEP 1 — Certificate Snapshot (Modular Bento Row) */}
                  <section className="ecm2-step-section">
                    <div className="ecm2-step-header">
                      <div className="ecm2-step-title-group">
                        <span className="ecm2-step-num is-done">1</span>
                        <div className="ecm2-step-heading-copy">
                          <h3>Certificate Snapshot</h3>
                          <span>
                            {selectedCert.formNumber || "Exemption Certificate"} ·{" "}
                            {(selectedCert.coveredStates?.length
                              ? selectedCert.coveredStates
                              : [selectedCert.stateCode]
                            ).join(", ")}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`ecm2-cust-status-badge tone-${
                          selectedCert.reviewStatus === "approved"
                            ? "valid"
                            : selectedCert.reviewStatus === "rejected"
                            ? "danger"
                            : "pending"
                        }`}
                      >
                        {selectedCert.reviewStatus === "approved"
                          ? "Approved"
                          : selectedCert.reviewStatus === "rejected"
                          ? "Needs Fix"
                          : "Pending Review"}
                      </span>
                    </div>

                    {/* 2-Card Bento Row: Validation Score Ring + Structured Details */}
                    <div className="ecm2-bento-score-row">
                      <div className="ecm2-bento-card ecm2-bento-score-card">
                        <div className="ecm2-score-ring-wrap" aria-label={`Validation score ${scoreValue} percent`}>
                          <svg className="ecm2-score-svg" viewBox="0 0 80 80">
                            <circle
                              className="ecm2-score-track"
                              cx="40"
                              cy="40"
                              r={scoreRadius}
                            />
                            <circle
                              className={`ecm2-score-fill tone-${scoreTone}`}
                              cx="40"
                              cy="40"
                              r={scoreRadius}
                              strokeDasharray={scoreCircumference}
                              strokeDashoffset={scoreOffset}
                            />
                          </svg>
                          <div className="ecm2-score-center">
                            <strong>{scoreValue}%</strong>
                          </div>
                        </div>
                        <span className="ecm2-score-title">Validation Score</span>
                        <span className={`ecm2-score-sub tone-${scoreTone}`}>{scoreLabel}</span>
                      </div>

                      <div className="ecm2-bento-card ecm2-bento-details-card">
                        <div className="ecm2-bento-kv-grid">
                          <div className="ecm2-bento-kv-item">
                            <span className="ecm2-bento-kv-label">Form</span>
                            <strong className="ecm2-bento-kv-value">
                              {selectedCert.formNumber || "Exemption Form"}
                            </strong>
                          </div>
                          <div className="ecm2-bento-kv-item">
                            <span className="ecm2-bento-kv-label">Tax ID / Permit</span>
                            <div className="ecm2-bento-taxid-row">
                              <strong className="ecm2-bento-kv-value ecm2-mono">
                                {selectedCert.taxId || "—"}
                              </strong>
                              {selectedCert.taxId && (
                                <button
                                  type="button"
                                  className="ecm2-bento-copy-pill"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(selectedCert.taxId || "");
                                    setCopiedTaxId(true);
                                    window.setTimeout(() => setCopiedTaxId(false), 1800);
                                  }}
                                >
                                  {copiedTaxId ? "Copied" : "Copy"}
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="ecm2-bento-kv-item">
                            <span className="ecm2-bento-kv-label">Signed Date</span>
                            <strong className="ecm2-bento-kv-value">
                              {formatShortDate(selectedCert.signedDate)}
                            </strong>
                          </div>
                          <div className="ecm2-bento-kv-item">
                            <span className="ecm2-bento-kv-label">Expiration</span>
                            <strong className="ecm2-bento-kv-value">
                              {selectedCert.expirationDate
                                ? formatShortDate(selectedCert.expirationDate)
                                : "Blanket (No Expiry)"}
                            </strong>
                          </div>
                        </div>

                        {selectedCert.stateEvaluations && selectedCert.stateEvaluations.length > 0 && (
                          <div className="ecm2-rev-eval-pills" style={{ marginTop: "10px" }}>
                            {selectedCert.stateEvaluations.map((ev) => (
                              <span
                                key={ev.stateCode}
                                className={`ecm2-cust-cov-pill cov-${
                                  ev.status === "accepted"
                                    ? "valid"
                                    : ev.status === "conditional"
                                    ? "conditional"
                                    : "not_accepted"
                                }`}
                                title={ev.reason}
                              >
                                {ev.stateCode}:{" "}
                                {ev.status === "accepted"
                                  ? "Accepted"
                                  : ev.status === "conditional"
                                  ? "Conditional"
                                  : "Not Accepted"}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Real Human-Readable Validation Issues (Never Raw Metadata) */}
                    {humanValidationIssues.length > 0 && (
                      <div className="ecm2-bento-issues-card">
                        <div className="ecm2-bento-issues-head">
                          <AlertCircle size={14} />
                          <span>Items flagged on this certificate</span>
                        </div>
                        <ul>
                          {humanValidationIssues.map((iss, idx) => (
                            <li key={`${iss.code || "iss"}-${idx}`}>{iss.message}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Dedicated State Portal & Official Rules Strip */}
                    {(verifyInfo || cheatSheet.officialReferenceUrl) && (
                      <div className="ecm2-bento-portal-strip">
                        {verifyInfo && (
                          <a
                            href={verifyInfo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ecm2-bento-portal-link"
                          >
                            <ExternalLink size={13} />
                            <span>Verify on Official State Portal ({verifyInfo.label})</span>
                          </a>
                        )}
                        {cheatSheet.officialReferenceUrl && (
                          <a
                            href={cheatSheet.officialReferenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ecm2-bento-portal-link is-subtle"
                          >
                            <ShieldCheck size={13} />
                            <span>{cheatSheet.officialReferenceLabel}</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* Inline Uploaded Document Preview */}
                    {selectedCert.fileDataUrl && (
                      <div className="ecm2-rev-doc-box">
                        {selectedCert.mimeType === "application/pdf" && pdfBlobUrl ? (
                          <iframe
                            src={pdfBlobUrl}
                            title="Certificate PDF Preview"
                            className="ecm2-rev-pdf-frame"
                          />
                        ) : selectedCert.mimeType?.startsWith("image/") ? (
                          <img
                            src={selectedCert.fileDataUrl}
                            alt="Uploaded certificate"
                            className="ecm2-rev-img-preview"
                          />
                        ) : null}
                      </div>
                    )}
                  </section>

                  {/* STEP 2 — Mandatory Legal Checks (Guided Stepper) */}
                  <section className="ecm2-step-section">
                    <div className="ecm2-step-header">
                      <div className="ecm2-step-title-group">
                        <span className={`ecm2-step-num ${allMandatoryChecked ? "is-done" : "is-active"}`}>
                          {allMandatoryChecked ? <Check size={13} strokeWidth={3} /> : "2"}
                        </span>
                        <div className="ecm2-step-heading-copy">
                          <h3>{cheatSheet.heading}</h3>
                          <span>Confirm each required check before approving</span>
                        </div>
                      </div>
                      <span className={`ecm2-step-progress-pill ${allMandatoryChecked ? "is-complete" : ""}`}>
                        {mandatoryDoneCount} of {mandatoryTotal} complete
                      </span>
                    </div>

                    <div className="ecm2-bento-card ecm2-step-checklist-card" data-try-target="try-review-checks">
                      <div className="ecm2-step-check-list">
                        {cheatSheet.mandatoryChecks.map((item) => {
                          const isChecked = Boolean(checkedItems[item.id]);
                          return (
                            <label
                              key={item.id}
                              className={`ecm2-step-check-row ${isChecked ? "is-checked" : ""}`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  handleToggleChecklistItem(item.id, e.target.checked)
                                }
                              />
                              <span className="ecm2-step-check-box" aria-hidden="true">
                                {isChecked && <Check size={12} strokeWidth={3} />}
                              </span>
                              <span className="ecm2-step-check-text">{item.label}</span>
                            </label>
                          );
                        })}
                      </div>

                      {cheatSheet.recommendedChecks.length > 0 && (
                        <div className="ecm2-rec-collapse">
                          <button
                            type="button"
                            className="ecm2-rec-toggle-btn"
                            aria-expanded={recommendedOpen}
                            onClick={() => setRecommendedOpen((v) => !v)}
                          >
                            <span>
                              {recommendedOpen
                                ? "Hide recommended internal checks"
                                : `Show ${cheatSheet.recommendedChecks.length} recommended internal ${
                                    cheatSheet.recommendedChecks.length === 1 ? "check" : "checks"
                                  }`}
                            </span>
                            <ChevronDown
                              size={14}
                              style={{
                                transform: recommendedOpen ? "rotate(180deg)" : "rotate(0deg)",
                                transition: "transform 180ms ease",
                              }}
                            />
                          </button>

                          {recommendedOpen && (
                            <ul className="ecm2-rev-rec-list">
                              {cheatSheet.recommendedChecks.map((rec) => (
                                <li key={rec.id}>{rec.label}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* STEP 3 — Decision Notes & Quick Fix Reasons */}
                  {canReviewCerts && (
                    <section className="ecm2-step-section">
                      <div className="ecm2-step-header">
                        <div className="ecm2-step-title-group">
                          <span className={`ecm2-step-num ${allMandatoryChecked ? "is-active" : ""}`}>
                            3
                          </span>
                          <div className="ecm2-step-heading-copy">
                            <h3>Reviewer Notes &amp; Fix Reason</h3>
                            <span>Optional for approval, or pick a quick reason if requesting a fix</span>
                          </div>
                        </div>
                      </div>

                      <div className="ecm2-bento-card ecm2-step-notes-card">
                        <div className="ecm2-quick-pills" role="group" aria-label="Quick fix reasons">
                          {QUICK_FIX_REASONS.map((reason) => {
                            const isSelected = reviewNotes
                              .toLowerCase()
                              .includes(reason.toLowerCase());
                            return (
                              <button
                                key={reason}
                                type="button"
                                className={`ecm2-quick-pill ${isSelected ? "is-selected" : ""}`}
                                onClick={() => handleToggleQuickFixReason(reason)}
                              >
                                {reason}
                              </button>
                            );
                          })}
                        </div>

                        <label className="ecm2-bento-notes-field">
                          <span className="ecm2-sr-only">Reviewer notes or fix reason</span>
                          <textarea
                            rows={3}
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                            placeholder="Add an internal approval note, or explain what the customer should update..."
                          />
                        </label>
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === "certificates" && (
            <div className="ecm2-cust-certs-wrap ecm2-drawer-tab-pane">
              {activeCerts.length === 0 ? (
                <div className="ecm2-bento-card ecm2-cust-certs-empty">
                  <FileCheck2 size={28} color="#7c8b7f" />
                  <strong>No certificate on file yet</strong>
                  <p>
                    Upload a signed PDF directly or copy a one-click upload link to send to{" "}
                    {customer.companyName}.
                  </p>
                  <div className="ecm2-cust-detail-cta-row" style={{ width: "100%" }}>
                    <button
                      type="button"
                      className="ecm2-drawer-footer-btn secondary"
                      onClick={() => onCopyPortalLink(customer)}
                    >
                      <Copy size={15} /> Copy Portal Link
                    </button>
                    <button
                      type="button"
                      className="ecm2-drawer-footer-btn primary"
                      onClick={() => handleOpenReviewTab(true)}
                    >
                      <Upload size={15} /> Add Certificate
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#17231d" }}>
                      Active Certificates ({classifiedCerts.active.length})
                    </span>
                    {classifiedCerts.archived.length > 0 && (
                      <button
                        type="button"
                        className="ecm2-cust-inline-edit-link"
                        onClick={() => setShowArchivedCerts((v) => !v)}
                      >
                        {showArchivedCerts
                          ? `Hide replaced (${classifiedCerts.archived.length})`
                          : `Show replaced (${classifiedCerts.archived.length})`}
                      </button>
                    )}
                  </div>

                  <div className="ecm2-cust-cert-cards">
                    {classifiedCerts.active.map(({ cert, liveState }) => {
                      const reviewMeta =
                        liveState === "expired"
                          ? { label: "Expired", tone: "danger" }
                          : liveState === "expiring_soon"
                          ? { label: "Expiring Soon", tone: "expiring" }
                          : cert.reviewStatus === "approved"
                          ? { label: "Approved", tone: "valid" }
                          : cert.reviewStatus === "rejected"
                          ? { label: "Needs Fix", tone: "danger" }
                          : { label: "Pending Review", tone: "pending" };
                      return (
                        <div
                          key={cert.id}
                          className="ecm2-bento-card ecm2-cust-cert-card"
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            setSelectedCertId(cert.id);
                            setActiveTab("review");
                          }}
                        >
                          <div className="ecm2-cust-cert-top">
                            <div>
                              <strong>{cert.formNumber || "Exemption Certificate"}</strong>
                              <span>
                                {(cert.coveredStates?.length
                                  ? cert.coveredStates
                                  : [cert.stateCode]
                                ).join(", ")}{" "}
                                ·{" "}
                                {EXEMPTION_TYPE_LABELS[cert.exemptionType || customer.exemptionType]
                                  ?.label || "Exemption"}
                              </span>
                            </div>
                            <span className={`ecm2-cust-status-badge tone-${reviewMeta.tone}`}>
                              {reviewMeta.label}
                            </span>
                          </div>
                          <div className="ecm2-cust-cert-meta">
                            <span>Permit / ID: {cert.taxId || "—"}</span>
                            <span>Signed: {formatShortDate(cert.signedDate)}</span>
                            <span>
                              Expires:{" "}
                              {cert.expirationDate
                                ? formatShortDate(cert.expirationDate)
                                : "Blanket (No Expiry)"}
                            </span>
                          </div>
                          {(cert.submittedByName || cert.submittedByEmail) && (
                            <div style={{ fontSize: "11px", color: "#516058", marginTop: "6px", paddingTop: "6px", borderTop: "1px solid #eef1ec" }}>
                              Submitted by{" "}
                              <strong style={{ color: "#17231d" }}>
                                {cert.submittedByName || cert.submittedByEmail}
                              </strong>
                              {cert.submittedByName && cert.submittedByEmail ? ` (${cert.submittedByEmail})` : ""}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {showArchivedCerts && classifiedCerts.archived.length > 0 && (
                    <div style={{ marginTop: "8px" }}>
                      <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#6e7e75", marginBottom: "8px" }}>
                        Archived / Replaced Certificates ({classifiedCerts.archived.length})
                      </div>
                      <div className="ecm2-cust-cert-cards">
                        {classifiedCerts.archived.map(({ cert, supersededReason }) => (
                          <div
                            key={cert.id}
                            className="ecm2-bento-card ecm2-cust-cert-card"
                            style={{ cursor: "pointer", opacity: 0.78, background: "#f7f8f5" }}
                            onClick={() => {
                              setSelectedCertId(cert.id);
                              setActiveTab("review");
                            }}
                          >
                            <div className="ecm2-cust-cert-top">
                              <div>
                                <strong>{cert.formNumber || "Exemption Certificate"}</strong>
                                <span>
                                  {(cert.coveredStates?.length
                                    ? cert.coveredStates
                                    : [cert.stateCode]
                                  ).join(", ")}
                                </span>
                              </div>
                              <span className="ecm2-drawer-role-pill">Replaced</span>
                            </div>
                            <div className="ecm2-cust-cert-meta">
                              <span>Permit / ID: {cert.taxId || "—"}</span>
                              <span>
                                Expired:{" "}
                                {cert.expirationDate
                                  ? formatShortDate(cert.expirationDate)
                                  : "Blanket"}
                              </span>
                            </div>
                            {supersededReason && (
                              <div style={{ fontSize: "11px", color: "#6e7e75", marginTop: "5px" }}>
                                {supersededReason}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="ecm2-cust-detail-cta-row">
                    <button
                      type="button"
                      className="ecm2-drawer-footer-btn secondary"
                      onClick={() => onCopyPortalLink(customer)}
                    >
                      <Copy size={15} /> Copy Portal Link
                    </button>
                    <button
                      type="button"
                      className="ecm2-drawer-footer-btn primary"
                      onClick={() => {
                        setActiveTab("review");
                        setShowAddCertForm(true);
                      }}
                    >
                      <Plus size={15} /> Review / Add State Cert
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "activity" && (
            <div className="ecm2-bento-card ecm2-drawer-tab-pane">
              <div className="ecm2-cust-timeline">
                {activeCustomerTimeline.map((ev, idx) => (
                  <div key={ev.id} className="ecm2-cust-tl-item">
                    <div className="ecm2-cust-tl-rail" aria-hidden="true">
                      <span className={`ecm2-cust-tl-dot ${idx === 0 ? "is-latest" : ""}`} />
                      {idx < activeCustomerTimeline.length - 1 && (
                        <span className="ecm2-cust-tl-line" />
                      )}
                    </div>
                    <div className="ecm2-cust-tl-content">
                      <div className="ecm2-cust-tl-title">
                        {ev.dateLabel} — {ev.title}
                      </div>
                      <div className="ecm2-cust-tl-desc">{ev.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "reminders" && (
            <div className="ecm2-cust-reminders-wrap ecm2-drawer-tab-pane">
              <div className="ecm2-bento-card ecm2-cust-recipients-box">
                <div className="ecm2-cust-recipients-box-head">
                  <span>
                    Active Reminder Recipients ({resolvedRecipients ? resolvedRecipients.eligibleContacts.length : unifiedContacts.length})
                  </span>
                  {canManageCustomers && (
                    <button
                      type="button"
                      className="ecm2-cust-inline-edit-link"
                      onClick={() => {
                        setActiveTab("details");
                        setShowAddUserForm(true);
                      }}
                    >
                      Manage contacts
                    </button>
                  )}
                </div>
                <div className="ecm2-cust-cc-pills">
                  {(resolvedRecipients ? resolvedRecipients.eligibleContacts : unifiedContacts).map((u) => (
                    <span key={u.id} className="ecm2-cust-cc-pill">
                      {u.name} · {u.email}
                      {u.assignedStates && u.assignedStates.length > 0
                        ? ` (${u.assignedStates.join(", ")})`
                        : ""}
                    </span>
                  ))}
                </div>
                {resolvedRecipients && unifiedContacts.length > resolvedRecipients.eligibleContacts.length && (
                  <div style={{ fontSize: "11px", color: "#6e7e75", marginTop: "6px" }}>
                    +{unifiedContacts.length - resolvedRecipients.eligibleContacts.length} other{" "}
                    {unifiedContacts.length - resolvedRecipients.eligibleContacts.length === 1 ? "contact is" : "contacts are"}{" "}
                    paused or over the {MAX_REMINDER_CC_RECIPIENTS}-CC safety limit and won&apos;t be emailed automatically.
                  </div>
                )}
              </div>

              {activeCustomerEmails.length === 0 ? (
                <div className="ecm2-bento-card ecm2-cust-certs-empty">
                  <Mail size={26} color="#7c8b7f" />
                  <strong>No reminders sent yet</strong>
                  <p>
                    Send a branded exemption request email to {customer.companyName} with a direct
                    upload link.
                  </p>
                </div>
              ) : (
                <div className="ecm2-cust-rem-list">
                  {activeCustomerEmails.map((log) => (
                    <button
                      key={log.id}
                      type="button"
                      className="ecm2-bento-card ecm2-cust-rem-row"
                      onClick={() => onPreviewEmail(log)}
                    >
                      <div>
                        <strong>{log.subject || "Exemption Certificate Reminder"}</strong>
                        <span>
                          {formatFriendlyDateTime(log.scheduledAt || log.sentAt)} ·{" "}
                          {log.recipientEmail}
                        </span>
                      </div>
                      <span
                        className={`ecm2-cust-status-badge tone-${
                          log.deliveryStatus === "failed"
                            ? "danger"
                            : log.deliveryStatus === "scheduled"
                            ? "pending"
                            : "valid"
                        }`}
                      >
                        {log.deliveryStatus === "scheduled"
                          ? "Scheduled"
                          : log.deliveryStatus === "failed"
                          ? "Failed"
                          : "Sent"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Unified Sticky Bottom Dock (Zero Duplicate Buttons) */}
        <div className="ecm2-drawer-footer ecm2-bento-footer">
          {isReviewDecisionDockActive ? (
            <>
              <button
                type="button"
                className="ecm2-drawer-footer-btn secondary is-fix"
                onClick={handleTriggerRequestFix}
              >
                Request Fix
              </button>
              <button
                type="button"
                data-try-target="try-approve-cert"
                className="ecm2-drawer-footer-btn primary is-approve"
                disabled={!allMandatoryChecked}
                title={
                  allMandatoryChecked
                    ? "Approve this certificate"
                    : "Complete all mandatory legal checks above before approving"
                }
                onClick={handleTriggerApprove}
              >
                <CheckCircle2 size={16} />
                <span>
                  {!allMandatoryChecked
                    ? `Approve (${remainingMandatoryCount} ${
                        remainingMandatoryCount === 1 ? "check" : "checks"
                      } left)`
                    : selectedCert?.reviewStatus === "approved"
                    ? "Re-Approve"
                    : "Approve Certificate"}
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="ecm2-drawer-footer-btn secondary"
                disabled={!canSendEmails}
                onClick={() => onSendReminder(customer)}
              >
                Send reminder
              </button>
              <button
                type="button"
                className="ecm2-drawer-footer-btn primary"
                disabled={!canReviewCerts && !canManageCustomers}
                onClick={() => handleOpenReviewTab(true)}
              >
                {hasPendingCert ? "Review certificate" : "Add certificate"}
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
