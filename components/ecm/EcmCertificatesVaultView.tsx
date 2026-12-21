"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Filter,
  Info,
  Maximize2,
  MessageSquare,
  Minus,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import {
  ALL_US_STATES_51,
  EXEMPTION_TYPE_LABELS,
  EcmCertificate,
  EcmCustomer,
  EcmWorkspaceState,
  evaluateCustomerNexus,
  getCustomerAllStates,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import { getActiveOrg } from "@/lib/ecm/ecmSession";
import {
  EcmTryLiveScanOverlay,
  TRY_HANDWRITTEN_SAMPLE_PDF,
} from "@/components/ecm/EcmTryItOverlay";
import {
  getStateComplianceRule,
  getStateReviewerCheatSheet,
  getStateVerifyInfo,
} from "@/lib/ecm/ecmStateRules";
import {
  evaluateCertificateVerification,
  type ExtractedDocumentSnapshot,
  type VerificationCheckStatus,
} from "@/lib/ecm/ecmCertificateVerification";
import { formatAuditDetails } from "@/lib/ecm/ecmExport";
import { formatAuditAction } from "@/components/ecm/EcmDashboardSubpages";

export interface DemoCertificateUploadPayload {
  customer: EcmCustomer;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileDataUrl: string;
  extracted: ExtractedDocumentSnapshot;
}

export interface EcmCertificatesVaultViewProps {
  ws: EcmWorkspaceState;
  canReviewCerts: boolean;
  canManageCustomers: boolean;
  isTryMode?: boolean;
  isTryReviewStep?: boolean;
  tryHighlightCustomerId?: string | null;
  onTryAutoCheckComplete?: () => void;
  globalSearch?: string;
  onApproveCertificate: (customer: EcmCustomer, cert: EcmCertificate) => Promise<void> | void;
  onBulkApproveCertificates?: (entries: Array<{ customer: EcmCustomer; cert: EcmCertificate }>) => Promise<void> | void;
  onRequestCorrection: (customer: EcmCustomer, cert: EcmCertificate, reason: string) => Promise<void> | void;
  onOpenReviewModal: (customer: EcmCustomer) => void;
  onEditCustomer: (customer: EcmCustomer) => void;
  onOpenAddCustomer?: () => void;
  onOpenBulkPdf?: () => void;
  onOpenBulkImport?: (anchorEl: HTMLElement) => void;
  onUploadDemoCertificate?: (payload: DemoCertificateUploadPayload) => void;
  onPromptTrySignup?: () => void;
  onSaveNotes?: (customer: EcmCustomer, notes: string) => Promise<void> | void;
  onSaveGoodFaithChecks?: (customer: EcmCustomer, cert: EcmCertificate, checks: Record<string, boolean>) => Promise<void> | void;
  onDownloadDefensePacket?: (customer: EcmCustomer) => Promise<void> | void;
  onToast: (msg: string) => void;
}

interface VaultEntry {
  key: string;
  customer: EcmCustomer;
  cert: EcmCertificate | null;
  stateCode: string;
  certNumber: string;
  formShort: string;
  formLabel: string;
  expirationDate: string;
  uploadedAtMs: number;
  statusKey: "pending_review" | "needs_fix" | "valid" | "expiring_soon" | "expired" | "missing";
  isExpiring30: boolean;
  nexusStatus: "in_nexus" | "out_of_nexus" | "no_sales_tax";
}

type AiScanResult = ExtractedDocumentSnapshot;

type StatusTab = "all" | "action_needed" | "pending_review" | "valid" | "expiring" | "invalid";
type SortMode = "newest" | "expiring" | "company";
type RightTab = "certificate" | "validation" | "activity" | "notes";

const PAGE_SIZE = 10;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatShortDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return "—";
  const normalized = isoOrYmd.includes("T") ? isoOrYmd : `${isoOrYmd}T00:00:00`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) return isoOrYmd;
  const d = new Date(ms);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function daysUntil(ymd?: string): number | null {
  if (!ymd) return null;
  const normalized = ymd.includes("T") ? ymd : `${ymd}T00:00:00`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) return null;
  return Math.ceil((ms - Date.now()) / (1000 * 60 * 60 * 24));
}

function getVaultStatusMeta(statusKey: VaultEntry["statusKey"]): { label: string; tone: string } {
  switch (statusKey) {
    case "pending_review":
      return { label: "Pending Review", tone: "pending" };
    case "needs_fix":
      return { label: "Fix Needed", tone: "danger" };
    case "valid":
      return { label: "Valid", tone: "valid" };
    case "expiring_soon":
      return { label: "Expiring Soon", tone: "expiring" };
    case "expired":
      return { label: "Expired", tone: "danger" };
    default:
      return { label: "Missing", tone: "missing" };
  }
}

function buildFormShort(customer: EcmCustomer, cert: EcmCertificate | null): string {
  const formNum = (cert?.formNumber || customer.expectedForm || "").trim();
  if (formNum) return formNum;
  return "Resale Cert.";
}

function buildFormDisplay(customer: EcmCustomer, cert: EcmCertificate | null): string {
  const st = (cert?.stateCode || customer.stateCode || "US").toUpperCase();
  const exType = cert?.exemptionType || customer.exemptionType || "resale";
  const exLabel = EXEMPTION_TYPE_LABELS[exType]?.label || "Exemption";
  const formNum = (cert?.formNumber || customer.expectedForm || "").trim();
  const ruleForm = getStateComplianceRule(st, exType)?.officialFormName || "";
  if (formNum) {
    return `${formNum} (${exLabel})`;
  }
  if (ruleForm) return ruleForm;
  const stName = ALL_US_STATES_51.find((s) => s.code === st)?.name || st;
  return `${stName} ${exLabel} Certificate`;
}

function getOfficialFallbackPdf(stateCode: string, formNumber?: string): string {
  const st = (stateCode || "").toUpperCase();
  const fm = (formNumber || "").toUpperCase();
  if (st === "CA" || fm.includes("CDTFA")) return "/forms/ca-cdtfa-230.pdf";
  if (st === "TX" || fm.includes("01-339")) return "/forms/tx-01-339.pdf";
  if (st === "NY" || fm.includes("ST-120")) return "/forms/ny-st-120.pdf";
  if (fm.includes("F0003") || ["WA", "MI", "MN", "OH", "GA", "UT", "NC", "NJ"].includes(st)) {
    return "/forms/sst-f0003.pdf";
  }
  return "/forms/mtc-uniform.pdf";
}

function sanitizeCertificateFileUrl(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (/^https:\/\/[^\s<>"{}|\\^`]+$/i.test(trimmed)) return trimmed;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s<>"{}|\\^`]*)?$/i.test(trimmed)) return trimmed;
  if (/^blob:/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/forms/") && !trimmed.includes("..") && !/[\s<>"{}|\\^`]/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:(application\/pdf|image\/(png|jpeg|jpg|webp|gif));base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  return "";
}

function isSafeExternalHttpsUrl(raw?: string): boolean {
  const trimmed = (raw || "").trim();
  return /^https:\/\/[^\s<>"{}|\\^`]+$/i.test(trimmed);
}

function extractCachedAiFromIssues(cert: EcmCertificate | null): AiScanResult | null {
  if (!cert?.validationIssues || cert.validationIssues.length === 0) return null;
  for (const iss of cert.validationIssues) {
    if (iss.code === "__CHECKLIST_META__" && iss.message) {
      try {
        const parsed = JSON.parse(iss.message);
        if (parsed?.aiExtracted && typeof parsed.aiExtracted === "object") {
          const ex = parsed.aiExtracted;
          return {
            buyerLegalName: ex.buyerLegalName || ex.buyerCompanyName || ex.buyerName,
            buyerCompanyName: ex.buyerCompanyName || ex.buyerLegalName || ex.buyerName,
            buyerAddress: ex.buyerAddress,
            signerName: ex.signerName,
            documentType: ex.documentType,
            isExemptionDocument: ex.isExemptionDocument,
            isInvalidW9: ex.isInvalidW9,
            isBlankForm: typeof ex.isBlankForm === "boolean" ? ex.isBlankForm : undefined,
            filledFieldCount: typeof ex.filledFieldCount === "number" ? ex.filledFieldCount : undefined,
            totalFormFields: typeof ex.totalFormFields === "number" ? ex.totalFormFields : undefined,
            engine: typeof ex.engine === "string" ? ex.engine : undefined,
            stateCode: ex.stateCode,
            coveredStates: Array.isArray(ex.coveredStates) ? ex.coveredStates : undefined,
            exemptionType: ex.exemptionType,
            formNumber: ex.formNumber,
            taxId: ex.taxId || ex.permitNumber,
            signedDate: ex.signedDate,
            expirationDate: ex.expirationDate,
            hasSignature: ex.hasSignature,
            confidence: typeof ex.confidence === "number" ? ex.confidence : undefined,
            notes: ex.notes,
            cached: true,
            scannedAt: typeof parsed.aiScannedAt === "string" ? parsed.aiScannedAt : undefined,
          };
        }
      } catch {
        // Ignore malformed metadata
      }
    }
  }
  return null;
}

function extractSavedGoodFaithChecks(cert: EcmCertificate | null): Record<string, boolean> {
  if (!cert?.validationIssues || cert.validationIssues.length === 0) return {};
  for (const iss of cert.validationIssues) {
    if (iss.code === "__CHECKLIST_META__" && iss.message) {
      try {
        const parsed = JSON.parse(iss.message);
        if (parsed?.goodFaithChecks && typeof parsed.goodFaithChecks === "object") {
          const out: Record<string, boolean> = {};
          for (const [k, v] of Object.entries(parsed.goodFaithChecks)) {
            out[k] = Boolean(v);
          }
          return out;
        }
      } catch {
        // Ignore malformed metadata
      }
    }
  }
  return {};
}

export function EcmCertificatesVaultView({
  ws,
  canReviewCerts,
  canManageCustomers,
  isTryMode = false,
  isTryReviewStep = false,
  tryHighlightCustomerId = null,
  onTryAutoCheckComplete,
  globalSearch = "",
  onApproveCertificate,
  onBulkApproveCertificates,
  onRequestCorrection,
  onOpenReviewModal,
  onEditCustomer,
  onOpenAddCustomer,
  onOpenBulkPdf,
  onOpenBulkImport,
  onUploadDemoCertificate,
  onPromptTrySignup,
  onSaveNotes,
  onSaveGoodFaithChecks,
  onDownloadDefensePacket,
  onToast,
}: EcmCertificatesVaultViewProps) {
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [formFilter, setFormFilter] = useState("ALL");
  const [nexusFilter, setNexusFilter] = useState<"ALL" | "in_nexus" | "out_of_nexus">("ALL");
  const [onlyExpiring30, setOnlyExpiring30] = useState(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [showBulkMenu, setShowBulkMenu] = useState(false);
  const [showInspectorMenu, setShowInspectorMenu] = useState(false);
  const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [page, setPage] = useState(1);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspectorDismissed, setInspectorDismissed] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("certificate");
  const [zoomPct, setZoomPct] = useState(100);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [modalZoomPct, setModalZoomPct] = useState(100);
  const [actionBusy, setActionBusy] = useState(false);
  const [showCorrectionBox, setShowCorrectionBox] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);

  const [signedFileUrls, setSignedFileUrls] = useState<Record<string, string>>({});
  const [aiScanningKey, setAiScanningKey] = useState<string | null>(null);
  const [aiScanErrors, setAiScanErrors] = useState<Record<string, string>>({});
  const [aiScanResults, setAiScanResults] = useState<Record<string, AiScanResult>>({});
  const [goodFaithChecks, setGoodFaithChecks] = useState<Record<string, Record<string, boolean>>>({});
  const [demoUploading, setDemoUploading] = useState(false);
  const [showSampleScanAnim, setShowSampleScanAnim] = useState(false);
  const [tryAutoCheckStep, setTryAutoCheckStep] = useState(999);
  const [modalPdfLoaded, setModalPdfLoaded] = useState(false);
  const [showApprovalConfetti, setShowApprovalConfetti] = useState(false);
  const [connectorLineCoords, setConnectorLineCoords] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const signedFetchedKeysRef = useRef<Set<string>>(new Set());
  const demoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const tryAutoCheckedKeysRef = useRef<Set<string>>(new Set());
  const onTryAutoCheckCompleteRef = useRef(onTryAutoCheckComplete);
  onTryAutoCheckCompleteRef.current = onTryAutoCheckComplete;
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const modalStageRef = useRef<HTMLDivElement | null>(null);
  const modalSideScrollRef = useRef<HTMLDivElement | null>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfSettleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isTryReviewStep && !tryHighlightCustomerId) {
      setRightTab("validation");
    }
  }, [isTryReviewStep, tryHighlightCustomerId]);

  useEffect(() => {
    if (!showBulkMenu && !showInspectorMenu && !openRowMenuKey) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-cv-menu]")) return;
      setShowBulkMenu(false);
      setShowInspectorMenu(false);
      setOpenRowMenuKey(null);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showBulkMenu, showInspectorMenu, openRowMenuKey]);

  useEffect(() => {
    if (!previewModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewModalOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [previewModalOpen]);

  const allEntries = useMemo<VaultEntry[]>(() => {
    const list: VaultEntry[] = [];
    for (const c of ws.customers) {
      const certs = getCustomerCertificates(c);
      const nx = evaluateCustomerNexus(c, ws.nexusStates);
      if (certs.length > 0) {
        for (const cert of certs) {
          const expDays = daysUntil(cert.expirationDate);
          const isExp30 = expDays !== null && expDays >= 0 && expDays <= 30;
          let statusKey: VaultEntry["statusKey"] = "valid";
          if (cert.reviewStatus === "pending_review") {
            statusKey = "pending_review";
          } else if (cert.reviewStatus === "rejected") {
            statusKey = "needs_fix";
          } else if (expDays !== null && expDays < 0) {
            statusKey = "expired";
          } else if (expDays !== null && expDays <= 60) {
            statusKey = "expiring_soon";
          } else {
            statusKey = "valid";
          }
          const uploadedMs = Date.parse(cert.uploadedAt || c.updatedAt || c.createdAt || "");
          list.push({
            key: `${c.id}::${cert.id}`,
            customer: c,
            cert,
            stateCode: (cert.stateCode || c.stateCode || "US").toUpperCase(),
            certNumber: cert.taxId || c.customerCode || cert.formNumber || "—",
            formShort: buildFormShort(c, cert),
            formLabel: buildFormDisplay(c, cert),
            expirationDate: cert.expirationDate || "",
            uploadedAtMs: Number.isFinite(uploadedMs) ? uploadedMs : 0,
            statusKey,
            isExpiring30: isExp30,
            nexusStatus: nx.status,
          });
        }
      } else {
        const live = computeLiveCustomerStatus(c);
        const createdMs = Date.parse(c.updatedAt || c.createdAt || "");
        list.push({
          key: `${c.id}::none`,
          customer: c,
          cert: null,
          stateCode: (c.stateCode || "US").toUpperCase(),
          certNumber: c.customerCode || "—",
          formShort: buildFormShort(c, null),
          formLabel: buildFormDisplay(c, null),
          expirationDate: "",
          uploadedAtMs: Number.isFinite(createdMs) ? createdMs : 0,
          statusKey: live === "needs_fix" ? "needs_fix" : "missing",
          isExpiring30: false,
          nexusStatus: nx.status,
        });
      }
    }
    return list;
  }, [ws.customers, ws.nexusStates]);

  // Deduplicated counts for top KPIs and tabs
  const counts = useMemo(() => {
    let total = 0;
    let pending = 0;
    let valid = 0;
    let expiring = 0;
    let invalid = 0;
    for (const e of allEntries) {
      total += 1;
      if (e.statusKey === "pending_review") pending += 1;
      else if (e.statusKey === "valid") valid += 1;
      else if (e.statusKey === "expiring_soon") expiring += 1;
      else invalid += 1; // needs_fix, expired, missing
    }
    return {
      total,
      pending,
      valid,
      expiring,
      invalid,
      actionNeeded: pending + invalid,
    };
  }, [allEntries]);

  const availableStates = useMemo(() => {
    const s = new Set<string>();
    for (const e of allEntries) s.add(e.stateCode);
    return Array.from(s).sort();
  }, [allEntries]);

  const availableForms = useMemo(() => {
    const s = new Set<string>();
    for (const e of allEntries) {
      if (e.formShort) s.add(e.formShort);
    }
    return Array.from(s).sort();
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const localQ = searchQuery.trim().toLowerCase();
    const topQ = globalSearch.trim().toLowerCase();
    const out = allEntries.filter((e) => {
      if (
        statusTab === "action_needed" &&
        e.statusKey !== "pending_review" &&
        e.statusKey !== "needs_fix" &&
        e.statusKey !== "expired" &&
        e.statusKey !== "missing"
      ) {
        return false;
      }
      if (statusTab === "pending_review" && e.statusKey !== "pending_review") return false;
      if (statusTab === "valid" && e.statusKey !== "valid") return false;
      if (statusTab === "expiring" && e.statusKey !== "expiring_soon") return false;
      if (
        statusTab === "invalid" &&
        e.statusKey !== "needs_fix" &&
        e.statusKey !== "expired" &&
        e.statusKey !== "missing"
      ) {
        return false;
      }
      if (stateFilter !== "ALL" && e.stateCode !== stateFilter && !getCustomerAllStates(e.customer).includes(stateFilter)) {
        return false;
      }
      if (formFilter !== "ALL" && e.formShort !== formFilter) return false;
      if (nexusFilter === "in_nexus" && e.nexusStatus !== "in_nexus") return false;
      if (nexusFilter === "out_of_nexus" && e.nexusStatus === "in_nexus") return false;
      if (onlyExpiring30 && !e.isExpiring30) return false;
      const matchesTerm = (term: string) =>
        e.customer.companyName.toLowerCase().includes(term) ||
        e.customer.contactEmail.toLowerCase().includes(term) ||
        e.certNumber.toLowerCase().includes(term) ||
        e.formShort.toLowerCase().includes(term) ||
        e.formLabel.toLowerCase().includes(term) ||
        e.stateCode.toLowerCase().includes(term);
      if (localQ && !matchesTerm(localQ)) return false;
      if (topQ && !matchesTerm(topQ)) return false;
      return true;
    });

    out.sort((a, b) => {
      if (sortMode === "company") {
        return a.customer.companyName.localeCompare(b.customer.companyName);
      }
      if (sortMode === "expiring") {
        const parsedA = a.expirationDate ? Date.parse(a.expirationDate) : Number.MAX_SAFE_INTEGER;
        const parsedB = b.expirationDate ? Date.parse(b.expirationDate) : Number.MAX_SAFE_INTEGER;
        const da = Number.isFinite(parsedA) ? parsedA : Number.MAX_SAFE_INTEGER;
        const db = Number.isFinite(parsedB) ? parsedB : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      const prio = (s: VaultEntry["statusKey"]) =>
        s === "pending_review" ? 0 : s === "needs_fix" ? 1 : s === "expired" ? 2 : s === "expiring_soon" ? 3 : s === "valid" ? 4 : 5;
      const diff = prio(a.statusKey) - prio(b.statusKey);
      if (diff !== 0) return diff;
      return b.uploadedAtMs - a.uploadedAtMs;
    });

    return out;
  }, [allEntries, statusTab, stateFilter, formFilter, nexusFilter, onlyExpiring30, searchQuery, globalSearch, sortMode]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [statusTab, stateFilter, formFilter, nexusFilter, onlyExpiring30, searchQuery, globalSearch, sortMode]);

  const pagedEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  const activeEntry = useMemo(() => {
    if (inspectorDismissed) return null;
    if (selectedKey) {
      const found = filteredEntries.find((e) => e.key === selectedKey);
      if (found) return found;
    }
    if (isTryMode && tryHighlightCustomerId) {
      const tryMatch = filteredEntries.find((e) => e.customer.id === tryHighlightCustomerId);
      if (tryMatch) return tryMatch;
    }
    return pagedEntries[0] || filteredEntries[0] || null;
  }, [inspectorDismissed, selectedKey, filteredEntries, pagedEntries, isTryMode, tryHighlightCustomerId]);

  useEffect(() => {
    if (!isTryMode || !tryHighlightCustomerId) return;
    const match = allEntries.find((e) => e.customer.id === tryHighlightCustomerId);
    if (match) {
      setInspectorDismissed(false);
      setSelectedKey(match.key);
      setRightTab("certificate");
    }
  }, [isTryMode, tryHighlightCustomerId, allEntries]);

  useEffect(() => {
    setShowCorrectionBox(false);
    setCorrectionReason("");
    setZoomPct(100);
    setModalZoomPct(100);
    setPreviewModalOpen(false);
    setNotesDraft(activeEntry?.customer.internalNotes || "");
  }, [activeEntry?.key, activeEntry?.customer.internalNotes]);

  // Resolve file URL for activeEntry: cert.fileDataUrl -> signed storagePath -> official form template fallback
  const rawFileUrl = sanitizeCertificateFileUrl(
    activeEntry?.cert?.fileDataUrl || (activeEntry ? signedFileUrls[activeEntry.key] : "")
  );
  const fallbackTemplateUrl =
    activeEntry?.cert && !rawFileUrl
      ? getOfficialFallbackPdf(activeEntry.stateCode, activeEntry.cert.formNumber || activeEntry.customer.expectedForm)
      : "";
  const resolvedFileUrl = sanitizeCertificateFileUrl(rawFileUrl || fallbackTemplateUrl);
  const isTemplateFallback = Boolean(!rawFileUrl && fallbackTemplateUrl);

  // Hydrate Supabase Storage signed URL if cert has storagePath/filePath but no fileDataUrl
  useEffect(() => {
    const storedPath = activeEntry?.cert?.storagePath || activeEntry?.cert?.filePath;
    if (!storedPath || activeEntry?.cert?.fileDataUrl) return;
    if (signedFileUrls[activeEntry.key] || signedFetchedKeysRef.current.has(activeEntry.key)) return;
    signedFetchedKeysRef.current.add(activeEntry.key);
    const orgId = getActiveOrg()?.id;
    void fetch("/api/ecm/validate-certificate/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "get_certificate_file_url",
        org_id: orgId,
        storage_path: storedPath,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const resolvedSignedUrl = data?.file_url || data?.url;
        if (data?.ok && resolvedSignedUrl) {
          setSignedFileUrls((prev) => ({ ...prev, [activeEntry.key]: resolvedSignedUrl }));
        }
      })
      .catch(() => {});
  }, [activeEntry?.key, activeEntry?.cert?.storagePath, activeEntry?.cert?.filePath, activeEntry?.cert?.fileDataUrl, signedFileUrls]);

  const cachedAiForActive = useMemo(
    () => extractCachedAiFromIssues(activeEntry?.cert || null),
    [activeEntry?.cert]
  );

  const activeAiResult = activeEntry
    ? aiScanResults[activeEntry.key] || cachedAiForActive || undefined
    : undefined;

  const getValidStoragePath = (cert: EcmCertificate | null | undefined): string => {
    const raw = (cert?.storagePath || cert?.filePath || "").replace(/^storage:/, "").trim();
    if (!raw || raw === "portal_upload" || raw === "data_url" || raw === "dashboard_entry") {
      return "";
    }
    return raw;
  };

  const activeStoredPath = getValidStoragePath(activeEntry?.cert);
  const canRunAiForActive = Boolean(canReviewCerts && activeEntry?.cert && (activeStoredPath || rawFileUrl));

  const handleDemoCertificateFileChange = async (file: File) => {
    if (demoUploading) return;
    if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name) && file.type !== "application/pdf" && !file.type.startsWith("image/")) {
      onToast("Please upload a PDF, PNG, JPG, or WebP certificate.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onToast("Demo uploads are limited to 2 MB. Start a free trial for files up to 10 MB.");
      return;
    }
    const targetCustomer = activeEntry?.customer || ws.customers[0];
    if (!targetCustomer) {
      onToast("Add a customer first before uploading a certificate.");
      return;
    }
    setDemoUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      const mimeType = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png");
      const res = await fetch("/api/ecm/ocr-certificate/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          demoMode: true,
          fileName: file.name,
          mimeType,
          fileBase64: dataUrl,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
        scannedAt?: string;
        extracted?: Record<string, unknown>;
      };
      if (!res.ok || !data.ok || !data.extracted) {
        onToast(data.error || "Could not scan that file right now.");
        if (res.status === 429 || data.code === "demo_scan_limit") {
          onPromptTrySignup?.();
        }
        return;
      }
      const ex = data.extracted;
      const snapshot: ExtractedDocumentSnapshot = {
        buyerLegalName: String(ex.buyerLegalName || ex.buyerCompanyName || targetCustomer.companyName),
        buyerCompanyName: String(ex.buyerCompanyName || ex.buyerLegalName || targetCustomer.companyName),
        buyerAddress: typeof ex.buyerAddress === "string" ? ex.buyerAddress : undefined,
        signerName: typeof ex.signerName === "string" ? ex.signerName : undefined,
        documentType: typeof ex.documentType === "string" ? ex.documentType : undefined,
        isExemptionDocument: typeof ex.isExemptionDocument === "boolean" ? ex.isExemptionDocument : true,
        isInvalidW9: typeof ex.isInvalidW9 === "boolean" ? ex.isInvalidW9 : false,
        isBlankForm: typeof ex.isBlankForm === "boolean" ? ex.isBlankForm : false,
        stateCode: typeof ex.stateCode === "string" ? ex.stateCode : targetCustomer.stateCode,
        coveredStates: Array.isArray(ex.coveredStates) ? (ex.coveredStates as string[]) : undefined,
        exemptionType: typeof ex.exemptionType === "string" ? ex.exemptionType : targetCustomer.exemptionType,
        formNumber: typeof ex.formNumber === "string" ? ex.formNumber : targetCustomer.expectedForm,
        taxId: typeof ex.taxId === "string" ? ex.taxId : typeof ex.permitNumber === "string" ? ex.permitNumber : undefined,
        signedDate: typeof ex.signedDate === "string" ? ex.signedDate : undefined,
        expirationDate: typeof ex.expirationDate === "string" ? ex.expirationDate : undefined,
        hasSignature: typeof ex.hasSignature === "boolean" ? ex.hasSignature : undefined,
        confidence: typeof ex.confidence === "number" ? ex.confidence : 92,
        notes: typeof ex.notes === "string" ? ex.notes : undefined,
        cached: false,
        scannedAt: typeof data.scannedAt === "string" ? data.scannedAt : new Date().toISOString(),
      };
      onUploadDemoCertificate?.({
        customer: targetCustomer,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        fileDataUrl: dataUrl,
        extracted: snapshot,
      });
      setInspectorDismissed(false);
      setRightTab("validation");
      onToast(`Scanned ${file.name} and updated verification checks.`);
    } catch (err) {
      onToast((err as Error).message || "Could not upload certificate.");
    } finally {
      setDemoUploading(false);
    }
  };

  const runDocumentVerification = async (
    entry: VaultEntry,
    fileUrl: string,
    options?: { forceRescan?: boolean; silent?: boolean }
  ) => {
    const storedPath = getValidStoragePath(entry.cert);
    if (!entry.cert || (!storedPath && !fileUrl)) return;
    const forceRescan = Boolean(options?.forceRescan);
    const silent = Boolean(options?.silent);

    // In /try sandbox mode, pre-filled sample PDFs verify locally with zero AI cost and zero 401 errors.
    if (isTryMode && (!fileUrl.startsWith("data:") || fileUrl.startsWith("data:image/svg+xml"))) {
      const localResult: AiScanResult = {
        buyerLegalName: entry.cert.buyerLegalName || entry.customer.companyName,
        buyerCompanyName: entry.cert.buyerLegalName || entry.customer.companyName,
        documentType: "exemption_certificate",
        isExemptionDocument: true,
        isInvalidW9: false,
        isBlankForm: false,
        stateCode: entry.cert.stateCode || entry.customer.stateCode,
        coveredStates: entry.cert.coveredStates,
        exemptionType: entry.cert.exemptionType || entry.customer.exemptionType,
        formNumber: entry.cert.formNumber || entry.customer.expectedForm,
        taxId: entry.cert.taxId,
        signedDate: entry.cert.signedDate,
        expirationDate: entry.cert.expirationDate,
        hasSignature: entry.cert.hasSignature ?? true,
        confidence: 98,
        cached: true,
        scannedAt: entry.cert.uploadedAt || new Date().toISOString(),
      };
      setAiScanResults((prev) => ({ ...prev, [entry.key]: localResult }));
      if (!silent) onToast("Loaded sample certificate verification checks.");
      return;
    }

    setAiScanningKey(entry.key);
    setAiScanErrors((prev) => {
      const next = { ...prev };
      delete next[entry.key];
      return next;
    });
    try {
      const fileName = entry.cert.fileName || `${entry.stateCode}-certificate.pdf`;
      const orgId = getActiveOrg()?.id;
      let res: Response;
      if (storedPath && !isTryMode) {
        res = await fetch("/api/ecm/ocr-certificate/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            org_id: orgId,
            certificateId: entry.cert.id,
            fileName,
            storage_path: storedPath,
            forceRescan,
          }),
        });
      } else if (fileUrl.startsWith("data:")) {
        res = await fetch("/api/ecm/ocr-certificate/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            ...(isTryMode ? { demoMode: true } : { org_id: orgId, certificateId: entry.cert.id }),
            fileName,
            fileBase64: fileUrl,
            forceRescan,
          }),
        });
      } else {
        const absoluteUrl = fileUrl.startsWith("/") ? `${window.location.origin}${fileUrl}` : fileUrl;
        const fileRes = await fetch(absoluteUrl);
        if (!fileRes.ok) throw new Error("Could not load certificate file for verification.");
        const blob = await fileRes.blob();
        const form = new FormData();
        form.append("file", new File([blob], fileName, { type: blob.type || "application/pdf" }));
        form.append("fileName", fileName);
        if (isTryMode) {
          form.append("demoMode", "true");
        } else {
          if (orgId) form.append("org_id", orgId);
          if (entry.cert.id) form.append("certificateId", entry.cert.id);
        }
        if (forceRescan) form.append("forceRescan", "true");
        res = await fetch("/api/ecm/ocr-certificate/", {
          method: "POST",
          credentials: "same-origin",
          body: form,
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        const msg = data?.error || "Certificate verification could not process this file.";
        setAiScanErrors((prev) => ({ ...prev, [entry.key]: msg }));
        if (!silent) onToast(msg);
        if (isTryMode && (res.status === 429 || data?.code === "demo_scan_limit")) {
          onPromptTrySignup?.();
        }
        return;
      }
      const ex = data.extracted || {};
      setAiScanResults((prev) => ({
        ...prev,
        [entry.key]: {
          buyerLegalName: ex.buyerLegalName || ex.buyerCompanyName || ex.buyerName,
          buyerCompanyName: ex.buyerCompanyName || ex.buyerLegalName || ex.buyerName,
          buyerAddress: ex.buyerAddress,
          signerName: ex.signerName,
          documentType: ex.documentType,
          isExemptionDocument: ex.isExemptionDocument,
          isInvalidW9: ex.isInvalidW9,
          isBlankForm: typeof ex.isBlankForm === "boolean" ? ex.isBlankForm : undefined,
          filledFieldCount: typeof ex.filledFieldCount === "number" ? ex.filledFieldCount : undefined,
          totalFormFields: typeof ex.totalFormFields === "number" ? ex.totalFormFields : undefined,
          engine: typeof ex.engine === "string" ? ex.engine : undefined,
          stateCode: ex.stateCode,
          coveredStates: Array.isArray(ex.coveredStates) ? ex.coveredStates : undefined,
          exemptionType: ex.exemptionType,
          formNumber: ex.formNumber,
          taxId: ex.taxId || ex.permitNumber,
          signedDate: ex.signedDate,
          expirationDate: ex.expirationDate,
          hasSignature: ex.hasSignature,
          confidence: typeof ex.confidence === "number" ? ex.confidence : undefined,
          notes: ex.notes,
          cached: Boolean(data.cached),
          scannedAt: typeof data.scannedAt === "string" ? data.scannedAt : new Date().toISOString(),
        },
      }));
      if (!silent) {
        onToast(
          data.unchangedFile
            ? "This file hasn't changed — showing your saved verification results."
            : data.cached
            ? "Loaded saved verification results."
            : "Certificate verification complete."
        );
      }
    } catch (err) {
      const msg = (err as Error).message || "Network error during certificate verification.";
      setAiScanErrors((prev) => ({ ...prev, [entry.key]: msg }));
      if (!silent) onToast(msg);
    } finally {
      setAiScanningKey((cur) => (cur === entry.key ? null : cur));
    }
  };

  const activeGoodFaithSheet = useMemo(() => {
    if (!activeEntry) return null;
    return getStateReviewerCheatSheet(
      activeEntry.stateCode,
      activeEntry.cert?.formNumber || activeEntry.customer.expectedForm || ""
    );
  }, [activeEntry]);

  const activeEntryKey = activeEntry?.key || "";
  const savedGoodFaithForActive = useMemo(
    () => extractSavedGoodFaithChecks(activeEntry?.cert || null),
    [activeEntry?.cert]
  );
  const activeCheckedMap = activeEntryKey
    ? { ...savedGoodFaithForActive, ...(goodFaithChecks[activeEntryKey] || {}) }
    : {};
  const isAiScanningActive = Boolean(activeEntryKey && aiScanningKey === activeEntryKey);
  const activeAiError = activeEntryKey ? aiScanErrors[activeEntryKey] : undefined;

  const hasUploadedFileForActive = Boolean(activeStoredPath || rawFileUrl);

  const activeVerification = useMemo(() => {
    if (!activeEntry) return null;
    const certWithFile = activeEntry.cert
      ? {
          ...activeEntry.cert,
          hasUploadedFile: hasUploadedFileForActive,
        }
      : null;
    return evaluateCertificateVerification({
      customer: activeEntry.customer,
      cert: certWithFile,
      extracted: activeAiResult || null,
    });
  }, [activeEntry, activeAiResult, hasUploadedFileForActive]);

  const approveBlockedReason = !activeEntry?.cert
    ? "No certificate record selected."
    : !hasUploadedFileForActive
    ? "Upload or collect a signed customer certificate before approving."
    : activeVerification && activeVerification.blockerCount > 0
    ? `Resolve ${activeVerification.blockerCount} verification ${
        activeVerification.blockerCount === 1 ? "issue" : "issues"
      } before approving.`
    : null;

  const isApproveDisabled =
    !canReviewCerts ||
    !activeEntry?.cert ||
    actionBusy ||
    activeEntry.cert.reviewStatus === "approved" ||
    Boolean(approveBlockedReason);

  const summaryChecks = useMemo(() => {
    if (!activeVerification) return [];
    const priority = (s: VerificationCheckStatus) =>
      s === "fail" ? 0 : s === "warn" ? 1 : s === "pass" ? 2 : 3;
    return [...activeVerification.checks].sort((a, b) => priority(a.status) - priority(b.status));
  }, [activeVerification]);

  const gfChecks = useMemo(
    () => activeGoodFaithSheet?.mandatoryChecks || [],
    [activeGoodFaithSheet]
  );
  const verifyStepCount = summaryChecks.length || 6;
  const totalTrySteps = verifyStepCount + gfChecks.length;
  const isTryTargetEntry = Boolean(
    isTryMode &&
      tryHighlightCustomerId &&
      activeEntry?.customer.id === tryHighlightCustomerId &&
      activeEntry?.cert &&
      activeEntry.cert.reviewStatus !== "approved"
  );
  const isTryAutoChecking = isTryTargetEntry && tryAutoCheckStep < totalTrySteps;
  const hasStartedTryChecks = isTryAutoChecking && tryAutoCheckStep >= 0;

  const getCheckPdfSpot = (checkId: string | undefined) => {
    switch (checkId) {
      case "document_type":
      case "state_form":
        return { cxPct: 21, cyPct: 5.8, rxPct: 16, ryPct: 2.5 };
      case "tax_id":
      case "ca_permit":
        return { cxPct: 45, cyPct: 21.3, rxPct: 12, ryPct: 2.3 };
      case "buyer_name":
      case "ca_buyer":
        return { cxPct: 21, cyPct: 77.3, rxPct: 14, ryPct: 2.2 };
      case "ca_desc":
      case "expiration":
        return { cxPct: 45, cyPct: 52.5, rxPct: 37, ryPct: 5.2 };
      case "signature_date":
      case "ca_sig":
        return { cxPct: 22, cyPct: 80.5, rxPct: 14, ryPct: 2.4 };
      default:
        return { cxPct: 45, cyPct: 52.5, rxPct: 22, ryPct: 4 };
    }
  };

  const getStepCheckId = (stepIdx: number): string | undefined => {
    if (stepIdx < verifyStepCount) return summaryChecks[stepIdx]?.id;
    return gfChecks[stepIdx - verifyStepCount]?.id;
  };

  // Reset PDF loaded state when modal closes or switches certificate, with fallback if browser PDF viewer omits onLoad.
  useEffect(() => {
    if (pdfSettleTimerRef.current !== null) {
      window.clearTimeout(pdfSettleTimerRef.current);
      pdfSettleTimerRef.current = null;
    }
    if (!previewModalOpen) {
      setModalPdfLoaded(false);
      return;
    }
    setModalPdfLoaded(false);
    const fallbackTimer = window.setTimeout(() => {
      setModalPdfLoaded(true);
    }, 6500);
    return () => {
      window.clearTimeout(fallbackTimer);
      if (pdfSettleTimerRef.current !== null) {
        window.clearTimeout(pdfSettleTimerRef.current);
        pdfSettleTimerRef.current = null;
      }
    };
  }, [previewModalOpen, activeEntry?.key]);

  const handleModalPreviewLoad = (delayMs: number) => {
    if (pdfSettleTimerRef.current !== null) {
      window.clearTimeout(pdfSettleTimerRef.current);
    }
    pdfSettleTimerRef.current = window.setTimeout(() => {
      pdfSettleTimerRef.current = null;
      setModalPdfLoaded(true);
    }, delayMs);
  };

  // Effect 1: Open the preview modal when the try-mode target certificate becomes active.
  useEffect(() => {
    if (!isTryTargetEntry || !activeEntry?.key) return;
    if (tryAutoCheckedKeysRef.current.has(activeEntry.key)) {
      setTryAutoCheckStep(totalTrySteps);
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const openModalDelay = reduced ? 120 : 450;
    const entryKey = activeEntry.key;

    setTryAutoCheckStep(-1);
    setGoodFaithChecks((prev) => ({ ...prev, [entryKey]: {} }));
    const timer = window.setTimeout(() => {
      setModalZoomPct(100);
      setPreviewModalOpen(true);
    }, openModalDelay);
    return () => window.clearTimeout(timer);
  }, [isTryTargetEntry, activeEntry?.key, totalTrySteps]);

  // Effect 2: Wait until the certificate PDF/image is loaded in the modal, then step through Verification + Good-Faith Checklist slowly.
  useEffect(() => {
    if (!previewModalOpen || !modalPdfLoaded || !isTryTargetEntry || !activeEntry?.key) return;
    if (tryAutoCheckedKeysRef.current.has(activeEntry.key)) {
      setTryAutoCheckStep(totalTrySteps);
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const initialPause = reduced ? 200 : 1500;
    const stepMs = reduced ? 260 : 4200;
    const entryKey = activeEntry.key;
    const gfIds = gfChecks.map((item) => item.id);
    const timers: number[] = [];

    for (let s = 0; s <= totalTrySteps; s++) {
      timers.push(
        window.setTimeout(() => {
          setTryAutoCheckStep(s);
          if (s > verifyStepCount) {
            const gfIdx = s - verifyStepCount - 1;
            const gfId = gfIds[gfIdx];
            if (gfId) {
              setGoodFaithChecks((prev) => ({
                ...prev,
                [entryKey]: {
                  ...(prev[entryKey] || {}),
                  [gfId]: true,
                },
              }));
            }
          }
          if (s === totalTrySteps) {
            tryAutoCheckedKeysRef.current.add(entryKey);
            timers.push(
              window.setTimeout(() => {
                onTryAutoCheckCompleteRef.current?.();
              }, reduced ? 200 : 1400)
            );
          }
        }, initialPause + s * stepMs)
      );
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [previewModalOpen, modalPdfLoaded, isTryTargetEntry, activeEntry?.key, verifyStepCount, totalTrySteps, gfChecks]);

  // Scroll active check into view and keep the connecting SVG line aligned with the circled PDF spot.
  useEffect(() => {
    if (!previewModalOpen || !hasStartedTryChecks || !modalPdfLoaded) {
      setConnectorLineCoords(null);
      return;
    }
    const activeEl = document.querySelector('[data-try-target="try-modal-active-check"]');
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    const updateCoords = () => {
      const bodyEl = modalBodyRef.current;
      const stageEl = modalStageRef.current;
      const targetEl = document.querySelector('[data-try-target="try-modal-active-check"]');
      if (!bodyEl || !stageEl || !(targetEl instanceof HTMLElement)) {
        setConnectorLineCoords(null);
        return;
      }
      const bodyRect = bodyEl.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      const activeRect = targetEl.getBoundingClientRect();
      const activeId = getStepCheckId(tryAutoCheckStep);
      const spot = getCheckPdfSpot(activeId);
      const x1 = stageRect.left - bodyRect.left + ((spot.cxPct + spot.rxPct) / 100) * stageRect.width;
      const y1 = stageRect.top - bodyRect.top + (spot.cyPct / 100) * stageRect.height;
      const x2 = activeRect.left - bodyRect.left;
      const y2 = activeRect.top - bodyRect.top + activeRect.height / 2;
      if (x2 > x1 + 12) {
        setConnectorLineCoords({ x1, y1, x2, y2 });
      } else {
        setConnectorLineCoords(null);
      }
    };
    const rafId = window.requestAnimationFrame(updateCoords);
    const settleTimer = window.setTimeout(updateCoords, 220);
    const sideScrollEl = modalSideScrollRef.current;
    sideScrollEl?.addEventListener("scroll", updateCoords, { passive: true });
    window.addEventListener("resize", updateCoords);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      sideScrollEl?.removeEventListener("scroll", updateCoords);
      window.removeEventListener("resize", updateCoords);
    };
  }, [previewModalOpen, isTryAutoChecking, modalPdfLoaded, tryAutoCheckStep, verifyStepCount]);

  // Celebratory confetti canvas animation when a certificate is approved.
  useEffect(() => {
    if (!showApprovalConfetti) return;
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const colors = ["#16a34a", "#22c55e", "#f59e0b", "#eab308", "#3b82f6", "#1e6b45"];
    const particles = Array.from({ length: 90 }, () => ({
      x: Math.random() * width,
      y: -20 - Math.random() * (height * 0.35),
      vx: (Math.random() - 0.5) * 4.5,
      vy: 2.8 + Math.random() * 4.2,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.22,
      color: colors[Math.floor(Math.random() * colors.length)],
      isRect: Math.random() > 0.3,
    }));

    const startMs = performance.now();
    const durationMs = 3200;
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - startMs;
      if (elapsed >= durationMs) {
        setShowApprovalConfetti(false);
        return;
      }
      ctx.clearRect(0, 0, width, height);
      const alpha = elapsed > durationMs - 700 ? Math.max(0, (durationMs - elapsed) / 700) : 1;
      ctx.globalAlpha = alpha;
      for (const p of particles) {
        p.x += p.vx;
        p.vy += 0.06;
        p.y += p.vy;
        p.rot += p.vRot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.isRect) {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.5);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [showApprovalConfetti]);

  const issueCheckCount = activeVerification
    ? activeVerification.blockerCount + activeVerification.warningCount
    : 0;

  const openCorrectionWithSuggestedReason = () => {
    setShowCorrectionBox((wasOpen) => {
      const nextOpen = !wasOpen;
      if (nextOpen && !correctionReason.trim() && activeVerification && issueCheckCount > 0) {
        setCorrectionReason(activeVerification.suggestedCorrectionReason);
      }
      return nextOpen;
    });
  };

  const activeTimeline = useMemo(() => {
    if (!activeEntry) return [];
    const nameLower = activeEntry.customer.companyName.toLowerCase();
    const emailLower = activeEntry.customer.contactEmail.toLowerCase();
    const out: Array<{ id: string; date: string; title: string; detail: string; ms: number }> = [];
    for (const ev of ws.auditEvents || []) {
      const hay = `${ev.details || ""} ${ev.actor || ""}`.toLowerCase();
      if (hay.includes(nameLower) || (emailLower && hay.includes(emailLower))) {
        const meta = formatAuditAction(ev.action);
        const ts = Date.parse(ev.createdAt);
        out.push({
          id: ev.id,
          date: formatShortDate(ev.createdAt),
          title: meta.label,
          detail: formatAuditDetails(ev.action, ev.details),
          ms: Number.isFinite(ts) ? ts : 0,
        });
      }
    }
    if (out.length === 0) {
      out.push({
        id: `init-${activeEntry.key}`,
        date: formatShortDate(activeEntry.cert?.uploadedAt || activeEntry.customer.createdAt),
        title: activeEntry.cert ? "Certificate submitted" : "Customer added",
        detail: activeEntry.cert
          ? `${activeEntry.cert.fileName || activeEntry.formLabel} uploaded for ${activeEntry.customer.companyName}.`
          : `Added ${activeEntry.customer.companyName} (${activeEntry.stateCode}) to your library.`,
        ms: activeEntry.uploadedAtMs,
      });
    }
    return out.sort((a, b) => b.ms - a.ms).slice(0, 15);
  }, [activeEntry, ws.auditEvents]);

  const dorPortal = activeEntry ? getStateVerifyInfo(activeEntry.stateCode) : null;
  const rangeStart = filteredEntries.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredEntries.length);

  const pageNumbers = useMemo(() => {
    const nums: Array<number | "ellipsis"> = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) nums.push(i);
      return nums;
    }
    nums.push(1);
    if (safePage > 3) nums.push("ellipsis");
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) nums.push(i);
    if (safePage < totalPages - 2) nums.push("ellipsis");
    nums.push(totalPages);
    return nums;
  }, [safePage, totalPages]);

  const allPagedChecked =
    pagedEntries.length > 0 && pagedEntries.every((e) => checkedKeys.includes(e.key));

  const handleToggleSelectAllPage = () => {
    if (allPagedChecked) {
      const pageSet = new Set(pagedEntries.map((e) => e.key));
      setCheckedKeys((prev) => prev.filter((k) => !pageSet.has(k)));
    } else {
      setCheckedKeys((prev) => Array.from(new Set([...prev, ...pagedEntries.map((e) => e.key)])));
    }
  };

  const handleDownloadPdf = async (entry: VaultEntry | null = activeEntry) => {
    const rawUrl =
      entry?.cert?.fileDataUrl ||
      (entry ? signedFileUrls[entry.key] : "") ||
      (entry?.cert ? getOfficialFallbackPdf(entry.stateCode, entry.cert.formNumber) : "");
    const url = sanitizeCertificateFileUrl(rawUrl);
    if (!url) {
      onToast("No uploaded PDF file available for this record yet.");
      return;
    }
    const fileName = entry?.cert?.fileName || `${entry?.stateCode}-${entry?.certNumber || "certificate"}.pdf`;
    try {
      const fetchUrl = url.startsWith("/") ? `${window.location.origin}${url}` : url;
      if (fetchUrl.startsWith("http://") || fetchUrl.startsWith("https://")) {
        const res = await fetch(fetchUrl);
        if (res.ok) {
          const blob = await res.blob();
          const objectUrl = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = objectUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
          return;
        }
      }
    } catch {
      // Fallback
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleApproveClick = async () => {
    if (!activeEntry?.cert || !canReviewCerts || actionBusy) return;
    setActionBusy(true);
    try {
      await onApproveCertificate(activeEntry.customer, activeEntry.cert);
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduced) {
        setShowApprovalConfetti(true);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleBulkApproveSelected = async () => {
    setShowBulkMenu(false);
    if (!canReviewCerts || actionBusy || checkedKeys.length === 0) {
      onToast("Select one or more certificates first using the checkboxes.");
      return;
    }
    const targets = allEntries.filter(
      (e) => checkedKeys.includes(e.key) && e.cert && e.cert.reviewStatus !== "approved"
    );
    if (targets.length === 0) {
      onToast("All selected records are already approved or missing a certificate.");
      setCheckedKeys([]);
      return;
    }
    setActionBusy(true);
    try {
      if (onBulkApproveCertificates) {
        await onBulkApproveCertificates(
          targets.map((entry) => ({ customer: entry.customer, cert: entry.cert! }))
        );
      } else {
        for (const entry of targets) {
          if (entry.cert) {
            await onApproveCertificate(entry.customer, entry.cert);
          }
        }
        onToast(`Approved ${targets.length} selected certificate${targets.length === 1 ? "" : "s"}.`);
      }
      setCheckedKeys([]);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitCorrection = async () => {
    if (!activeEntry?.cert || !canReviewCerts || actionBusy) return;
    const reason = correctionReason.trim() || "Please upload a signed, complete exemption certificate.";
    setActionBusy(true);
    try {
      await onRequestCorrection(activeEntry.customer, activeEntry.cert, reason);
      setShowCorrectionBox(false);
      setCorrectionReason("");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveNotesClick = async () => {
    if (!activeEntry || !onSaveNotes || notesSaving) return;
    setNotesSaving(true);
    try {
      await onSaveNotes(activeEntry.customer, notesDraft);
    } finally {
      setNotesSaving(false);
    }
  };

  const isPdfUrl = Boolean(
    resolvedFileUrl &&
      (activeEntry?.cert?.mimeType?.includes("pdf") ||
        activeEntry?.cert?.fileName?.toLowerCase().endsWith(".pdf") ||
        resolvedFileUrl.startsWith("data:application/pdf") ||
        resolvedFileUrl.toLowerCase().includes(".pdf"))
  );

  const isImageUrl = Boolean(
    resolvedFileUrl &&
      !isPdfUrl &&
      (activeEntry?.cert?.mimeType?.startsWith("image/") ||
        /\.(png|jpe?g|webp|gif)(\?|$)/i.test(resolvedFileUrl))
  );

  return (
    <div className="ecm2-cv-wrap">
      {/* Top Hero Banner + 4 Floating KPI Cards Row */}
      <div className="ecm2-cv-hero-row">
        <div className="ecm2-cv-hero-banner">
          <div className="ecm2-cv-hero-topo" aria-hidden="true">
            <svg viewBox="0 0 640 96" fill="none" preserveAspectRatio="none">
              <defs>
                <linearGradient id="ecmCvBannerGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#164829" />
                  <stop offset="60%" stopColor="#103b20" />
                  <stop offset="100%" stopColor="#0d321b" />
                </linearGradient>
                <clipPath id="ecmCvBannerClip">
                  <path d="M14 0 L640 0 C618 6 607 34 596 62 C586 84 576 96 554 96 L14 96 Q0 96 0 82 L0 14 Q0 0 14 0 Z" />
                </clipPath>
              </defs>
              <g clipPath="url(#ecmCvBannerClip)">
                <rect x="0" y="0" width="640" height="96" fill="url(#ecmCvBannerGrad)" />
                <path
                  d="M508 96 C536 74 558 46 604 34 L640 34 L640 96 Z"
                  fill="rgba(74, 152, 92, 0.34)"
                />
                <path
                  d="M544 96 C564 76 580 56 616 46 L640 46 L640 96 Z"
                  fill="rgba(96, 174, 112, 0.24)"
                />
              </g>
            </svg>
          </div>
          <div className="ecm2-cv-hero-content">
            <span className="ecm2-cv-hero-eyebrow">CERTIFICATES</span>
            <h1 className="ecm2-cv-hero-title">Exemption Certificate Manager</h1>
            <p className="ecm2-cv-hero-sub">
              Collect, review, and store buyer resale and exemption certificates in one place.
            </p>
          </div>
        </div>

        <div className="ecm2-cv-kpi-strip">
          <button
            type="button"
            className={`ecm2-cv-kpi-card is-total ${statusTab === "all" && !onlyExpiring30 ? "is-selected" : ""}`}
            onClick={() => {
              setStatusTab("all");
              setOnlyExpiring30(false);
            }}
          >
            <span className="ecm2-cv-kpi-text">
              <strong>{counts.total}</strong>
              <span>Total</span>
            </span>
          </button>

          <button
            type="button"
            className={`ecm2-cv-kpi-card is-valid ${statusTab === "valid" ? "is-selected" : ""}`}
            onClick={() => {
              setStatusTab("valid");
              setOnlyExpiring30(false);
            }}
          >
            <span className="ecm2-cv-kpi-text">
              <strong>{counts.valid}</strong>
              <span>Valid</span>
            </span>
          </button>

          <button
            type="button"
            className={`ecm2-cv-kpi-card is-expiring ${statusTab === "expiring" ? "is-selected" : ""}`}
            onClick={() => {
              setStatusTab("expiring");
              setOnlyExpiring30(false);
            }}
          >
            <span className="ecm2-cv-kpi-text">
              <strong>{counts.expiring}</strong>
              <span>Expiring</span>
            </span>
          </button>

          <button
            type="button"
            className={`ecm2-cv-kpi-card is-action ${statusTab === "action_needed" ? "is-selected" : ""}`}
            onClick={() => {
              setStatusTab("action_needed");
              setOnlyExpiring30(false);
            }}
          >
            <span className="ecm2-cv-kpi-text">
              <strong>{counts.actionNeeded}</strong>
              <span>Action Needed</span>
            </span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Split */}
      <div className={`ecm2-cv-split ${!activeEntry ? "is-single" : ""}`}>
        {/* LEFT COLUMN: Table Card */}
        <section className="ecm2-cv-table-card" aria-label="Certificates List">
          {/* Status Tabs */}
          <div className="ecm2-cv-status-tabs" role="tablist">
            {(
              [
                { id: "all", label: "All Certificates", count: counts.total, tone: "neutral" },
                ...(statusTab === "action_needed"
                  ? [{ id: "action_needed" as StatusTab, label: "Action Needed", count: counts.actionNeeded, tone: "red" }]
                  : []),
                { id: "pending_review", label: "Pending Review", count: counts.pending, tone: "red" },
                { id: "valid", label: "Valid", count: counts.valid, tone: "green" },
                { id: "expiring", label: "Expiring", count: counts.expiring, tone: "amber" },
                { id: "invalid", label: "Invalid", count: counts.invalid, tone: "red" },
              ] as { id: StatusTab; label: string; count: number; tone: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={statusTab === t.id}
                className={`ecm2-cv-status-tab ${statusTab === t.id ? "is-active" : ""}`}
                onClick={() => setStatusTab(t.id)}
              >
                <span>{t.label}</span>
                <span className={`ecm2-cv-tab-cnt tone-${t.tone}`}>{t.count}</span>
              </button>
            ))}
          </div>

          {/* Search + Filters + Bulk Actions Toolbar */}
          <div className="ecm2-cv-toolbar">
            <div className="ecm2-cv-search-box">
              <Search size={15} className="ecm2-cv-search-ico" />
              <input
                type="text"
                placeholder="Search by customer, certificate no., or state..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="ecm2-cv-clear-x"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="ecm2-cv-toolbar-btns">
              {isTryMode && (
                <input
                  ref={demoUploadInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void handleDemoCertificateFileChange(f);
                  }}
                />
              )}
              {!isTryMode && (canManageCustomers || canReviewCerts) && (
                <button
                  type="button"
                  className="ecm2-cv-tool-btn is-active"
                  disabled={demoUploading}
                  onClick={() => {
                    if (activeEntry) {
                      onOpenReviewModal(activeEntry.customer);
                    } else if (onOpenBulkPdf) {
                      onOpenBulkPdf();
                    }
                  }}
                >
                  <Upload size={14} />
                  <span>Upload Certificate</span>
                </button>
              )}
              <button
                type="button"
                className={`ecm2-cv-tool-btn ${showFiltersPanel || stateFilter !== "ALL" || formFilter !== "ALL" || nexusFilter !== "ALL" || onlyExpiring30 ? "is-active" : ""}`}
                onClick={() => setShowFiltersPanel((v) => !v)}
              >
                <Filter size={14} /> Filters
              </button>

              <div className="ecm2-cv-menu-wrap" data-cv-menu>
                <button
                  type="button"
                  className="ecm2-cv-tool-btn"
                  onClick={() => setShowBulkMenu((v) => !v)}
                >
                  <span>Bulk Actions{checkedKeys.length > 0 ? ` (${checkedKeys.length})` : ""}</span>
                  <ChevronDown size={14} />
                </button>
                {showBulkMenu && (
                  <div className="ecm2-cv-dropdown">
                    {canReviewCerts && (
                      <button type="button" onClick={() => void handleBulkApproveSelected()}>
                        <CheckCircle2 size={13} /> Approve Selected ({checkedKeys.length})
                      </button>
                    )}
                    {checkedKeys.length > 0 && (
                      <button type="button" onClick={() => { setCheckedKeys([]); setShowBulkMenu(false); }}>
                        <X size={13} /> Clear Selection
                      </button>
                    )}
                    {canManageCustomers && onOpenAddCustomer && (
                      <button type="button" onClick={() => { setShowBulkMenu(false); onOpenAddCustomer(); }}>
                        <Plus size={13} /> Add Customer
                      </button>
                    )}
                    {canManageCustomers && onOpenBulkPdf && (
                      <button type="button" onClick={() => { setShowBulkMenu(false); onOpenBulkPdf(); }}>
                        <Sparkles size={13} /> Bulk PDF Scan
                      </button>
                    )}
                    {canManageCustomers && onOpenBulkImport && (
                      <button
                        type="button"
                        onClick={(e) => {
                          setShowBulkMenu(false);
                          onOpenBulkImport(e.currentTarget);
                        }}
                      >
                        <Upload size={13} /> Bulk Import
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Expandable Filters Bar */}
          {showFiltersPanel && (
            <div className="ecm2-cv-filters-drawer">
              <label>
                <span>State</span>
                <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
                  <option value="ALL">All States</option>
                  {availableStates.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </label>

              <label>
                <span>Form</span>
                <select value={formFilter} onChange={(e) => setFormFilter(e.target.value)}>
                  <option value="ALL">All Forms</option>
                  {availableForms.map((fm) => (
                    <option key={fm} value={fm}>{fm}</option>
                  ))}
                </select>
              </label>

              <label>
                <span>Nexus</span>
                <select
                  value={nexusFilter}
                  onChange={(e) => setNexusFilter(e.target.value as "ALL" | "in_nexus" | "out_of_nexus")}
                >
                  <option value="ALL">All</option>
                  <option value="in_nexus">Active Nexus</option>
                  <option value="out_of_nexus">Out of Nexus</option>
                </select>
              </label>

              <label>
                <span>Sort</span>
                <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
                  <option value="newest">Review Priority</option>
                  <option value="expiring">Expiring Soonest</option>
                  <option value="company">Company A–Z</option>
                </select>
              </label>

              <label className="ecm2-cv-filter-chk">
                <input
                  type="checkbox"
                  checked={onlyExpiring30}
                  onChange={(e) => setOnlyExpiring30(e.target.checked)}
                />
                <span>Expiring ≤30d</span>
              </label>

              <button
                type="button"
                className="ecm2-cv-reset-btn"
                onClick={() => {
                  setSearchQuery("");
                  setStateFilter("ALL");
                  setFormFilter("ALL");
                  setNexusFilter("ALL");
                  setOnlyExpiring30(false);
                  setStatusTab("all");
                }}
              >
                Reset
              </button>
            </div>
          )}

          {/* Certificates Table */}
          <div className="ecm2-cv-table-scroll">
            <table className="ecm2-cv-table">
              <thead>
                <tr>
                  <th className="col-chk">
                    <input
                      type="checkbox"
                      checked={allPagedChecked}
                      onChange={handleToggleSelectAllPage}
                      aria-label="Select all on page"
                    />
                  </th>
                  <th>Customer</th>
                  <th>Form</th>
                  <th>State</th>
                  <th>Expiration</th>
                  <th>Status</th>
                  <th className="col-act" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {pagedEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="ecm2-cv-table-empty">
                      <div>No certificates match your current filters.</div>
                      <button
                        type="button"
                        className="ecm2-cv-tool-btn"
                        onClick={() => {
                          setStatusTab("all");
                          setStateFilter("ALL");
                          setFormFilter("ALL");
                          setNexusFilter("ALL");
                          setOnlyExpiring30(false);
                          setSearchQuery("");
                        }}
                      >
                        Reset Filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  pagedEntries.map((entry) => {
                    const isSelected = activeEntry?.key === entry.key;
                    const isChecked = checkedKeys.includes(entry.key);
                    const meta = getVaultStatusMeta(entry.statusKey);
                    return (
                      <tr
                        key={entry.key}
                        className={isSelected ? "is-selected" : ""}
                        onClick={() => {
                          setInspectorDismissed(false);
                          setSelectedKey(entry.key);
                        }}
                      >
                        <td className="col-chk" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            aria-label={`Select ${entry.customer.companyName}`}
                            onChange={() =>
                              setCheckedKeys((prev) =>
                                prev.includes(entry.key)
                                  ? prev.filter((k) => k !== entry.key)
                                  : [...prev, entry.key]
                              )
                            }
                          />
                        </td>
                        <td className="col-cust">
                          <span className="ecm2-cv-cust-cell">
                            <span className="ecm2-cv-cust-ico" aria-hidden="true">
                              <Building2 size={14} />
                            </span>
                            <span className="ecm2-cv-cust-name">{entry.customer.companyName}</span>
                          </span>
                        </td>
                        <td className="col-form">{entry.formShort}</td>
                        <td className="col-state">{entry.stateCode}</td>
                        <td className="col-exp">
                          {entry.expirationDate
                            ? formatShortDate(entry.expirationDate)
                            : entry.cert
                            ? "Blanket"
                            : "—"}
                        </td>
                        <td className="col-status">
                          <span className={`ecm2-cv-badge tone-${meta.tone}`}>{meta.label}</span>
                        </td>
                        <td className="col-act" onClick={(e) => e.stopPropagation()}>
                          <div className="ecm2-cv-menu-wrap" data-cv-menu>
                            <button
                              type="button"
                              className="ecm2-cv-dots-btn"
                              aria-label={`Actions for ${entry.customer.companyName}`}
                              onClick={() =>
                                setOpenRowMenuKey((cur) => (cur === entry.key ? null : entry.key))
                              }
                            >
                              <MoreHorizontal size={16} />
                            </button>
                            {openRowMenuKey === entry.key && (
                              <div className="ecm2-cv-dropdown is-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenRowMenuKey(null);
                                    setInspectorDismissed(false);
                                    setSelectedKey(entry.key);
                                    onOpenReviewModal(entry.customer);
                                  }}
                                >
                                  <Maximize2 size={13} /> Open Full Review
                                </button>
                                {canManageCustomers && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRowMenuKey(null);
                                      onEditCustomer(entry.customer);
                                    }}
                                  >
                                    <FileText size={13} /> Edit Customer
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenRowMenuKey(null);
                                    void handleDownloadPdf(entry);
                                  }}
                                >
                                  <Download size={13} /> Download PDF
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 25-per-page Pagination Footer */}
          <div className="ecm2-cv-pager">
            <span className="ecm2-cv-pager-range">
              {rangeStart}–{rangeEnd} of {filteredEntries.length}
            </span>
            <div className="ecm2-cv-pager-nums">
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
              </button>
              {pageNumbers.map((item, idx) =>
                item === "ellipsis" ? (
                  <span key={`el-${idx}`} className="ecm2-cv-pager-dots">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className={safePage === item ? "is-current" : ""}
                    onClick={() => setPage(item)}
                  >
                    {item}
                  </button>
                )
              )}
              <button
                type="button"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Detail Inspector Card */}
        {activeEntry && (
          <aside className="ecm2-cv-detail-card" aria-label="Certificate Details">
            {/* Customer Header + Close X */}
            <div className="ecm2-cv-detail-head">
              <div className="ecm2-cv-detail-ident">
                <span className="ecm2-cv-detail-ico" aria-hidden="true">
                  <Building2 size={18} />
                </span>
                <div className="ecm2-cv-detail-title">
                  <h2>{activeEntry.customer.companyName}</h2>
                  <span>{activeEntry.customer.contactEmail}</span>
                </div>
              </div>
              <button
                type="button"
                className="ecm2-cv-detail-close"
                aria-label="Close certificate preview"
                onClick={() => setInspectorDismissed(true)}
              >
                <X size={18} />
              </button>
            </div>

            {/* 4 Inspector Tabs */}
            <div className="ecm2-cv-detail-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "certificate"}
                className={`ecm2-cv-detail-tab ${rightTab === "certificate" ? "is-active" : ""}`}
                onClick={() => setRightTab("certificate")}
              >
                Certificate
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "validation"}
                className={`ecm2-cv-detail-tab ${rightTab === "validation" ? "is-active" : ""}`}
                onClick={() => setRightTab("validation")}
              >
                <span>Validation</span>
                <span
                  className={`ecm2-cv-tab-cnt ${
                    activeVerification?.blockerCount
                      ? "tone-red"
                      : activeVerification?.warningCount || activeVerification?.readiness === "pending_verification"
                      ? "tone-amber"
                      : activeVerification?.hasDocumentScan
                      ? "tone-green"
                      : "tone-neutral"
                  }`}
                >
                  {!activeVerification?.hasDocumentScan
                    ? "!"
                    : issueCheckCount > 0
                    ? issueCheckCount
                    : activeVerification?.passedCount ?? 0}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "activity"}
                className={`ecm2-cv-detail-tab ${rightTab === "activity" ? "is-active" : ""}`}
                onClick={() => setRightTab("activity")}
              >
                Activity
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "notes"}
                className={`ecm2-cv-detail-tab ${rightTab === "notes" ? "is-active" : ""}`}
                onClick={() => setRightTab("notes")}
              >
                Notes
              </button>
            </div>

            {/* Tab Body */}
            <div className="ecm2-cv-detail-body">
              {rightTab === "certificate" && (
                <>
                  {/* Preview + Metadata Grid */}
                  <div className="ecm2-cv-preview-split">
                    <div className="ecm2-cv-pdf-box">
                      {resolvedFileUrl ? (
                        <>
                          <div
                            className="ecm2-cv-pdf-viewport is-clickable"
                            role="button"
                            tabIndex={0}
                            aria-label="Open full-size certificate preview"
                            onClick={() => {
                              setModalZoomPct(100);
                              setPreviewModalOpen(true);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setModalZoomPct(100);
                                setPreviewModalOpen(true);
                              }
                            }}
                          >
                            <div
                              className="ecm2-cv-pdf-scaler"
                              style={{
                                transform: `scale(${zoomPct / 100})`,
                                transformOrigin: "top center",
                              }}
                            >
                              {isPdfUrl ? (
                                <iframe
                                  key={resolvedFileUrl}
                                  src={`${resolvedFileUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                                  title={activeEntry.cert?.fileName || "Certificate PDF Preview"}
                                  className="ecm2-cv-pdf-iframe is-thumb"
                                />
                              ) : isImageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={resolvedFileUrl}
                                  alt={activeEntry.cert?.fileName || "Certificate preview"}
                                  className="ecm2-cv-pdf-img"
                                />
                              ) : (
                                <iframe
                                  key={resolvedFileUrl}
                                  src={resolvedFileUrl}
                                  title={activeEntry.cert?.fileName || "Certificate Preview"}
                                  className="ecm2-cv-pdf-iframe is-thumb"
                                />
                              )}
                            </div>
                            <span className="ecm2-cv-expand-hint" aria-hidden="true">
                              <Maximize2 size={12} /> Click to expand
                            </span>
                          </div>
                          {isTemplateFallback && (
                            <span className="ecm2-cv-template-tag">Official Form Preview</span>
                          )}
                          <div className="ecm2-cv-pdf-pill">
                            <span>1 / 1</span>
                            <button
                              type="button"
                              aria-label="Zoom out"
                              onClick={() => setZoomPct((z) => Math.max(70, z - 15))}
                            >
                              <Minus size={12} />
                            </button>
                            <span>{zoomPct}%</span>
                            <button
                              type="button"
                              aria-label="Zoom in"
                              onClick={() => setZoomPct((z) => Math.min(160, z + 15))}
                            >
                              <Plus size={12} />
                            </button>
                            <button
                              type="button"
                              aria-label="Open full preview"
                              title="Open full-size certificate preview"
                              onClick={() => {
                                setModalZoomPct(100);
                                setPreviewModalOpen(true);
                              }}
                            >
                              <Maximize2 size={12} />
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="ecm2-cv-pdf-missing">
                          <FileText size={28} color="#64748b" />
                          <strong>No PDF Uploaded</strong>
                          <p>Upload a signed certificate or send the buyer a link.</p>
                          {(canReviewCerts || canManageCustomers) && (
                            <button
                              type="button"
                              className="ecm2-cv-tool-btn"
                              onClick={() => onOpenReviewModal(activeEntry.customer)}
                            >
                              <Upload size={13} /> Upload PDF
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <dl className="ecm2-cv-meta-list">
                      <div className="ecm2-cv-meta-row">
                        <dt>Certificate No.</dt>
                        <dd className="ecm2-cv-meta-copy">
                          <strong>{activeEntry.certNumber}</strong>
                          {activeEntry.certNumber && activeEntry.certNumber !== "—" && (
                            <button
                              type="button"
                              aria-label="Copy certificate number"
                              onClick={() => {
                                void navigator.clipboard?.writeText(activeEntry.certNumber);
                                onToast(`Copied ${activeEntry.certNumber}`);
                              }}
                            >
                              <Copy size={13} />
                            </button>
                          )}
                        </dd>
                      </div>

                      <div className="ecm2-cv-meta-row">
                        <dt>Form Type</dt>
                        <dd>{activeEntry.formLabel}</dd>
                      </div>

                      <div className="ecm2-cv-meta-row">
                        <dt>State</dt>
                        <dd>{activeEntry.stateCode}</dd>
                      </div>

                      <div className="ecm2-cv-meta-row">
                        <dt>Expiration</dt>
                        <dd className="ecm2-cv-meta-date">
                          <span>
                            {activeEntry.expirationDate
                              ? formatShortDate(activeEntry.expirationDate)
                              : activeEntry.cert
                              ? "Blanket"
                              : "—"}
                          </span>
                          <Calendar size={14} color="#64748b" />
                        </dd>
                      </div>

                      <div className="ecm2-cv-meta-row">
                        <dt>Nexus Status</dt>
                        <dd>
                          <span
                            className={`ecm2-cv-nexus-pill ${
                              activeEntry.nexusStatus === "in_nexus" ? "is-active" : ""
                            }`}
                          >
                            <CheckCircle2 size={12} />
                            {activeEntry.nexusStatus === "in_nexus"
                              ? "Active"
                              : activeEntry.nexusStatus === "no_sales_tax"
                              ? "No Tax"
                              : "Inactive"}
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Validation Summary Card */}
                  {activeVerification && (
                    <div className="ecm2-cv-summary-card" data-try-target="try-cert-verification">
                      <div className="ecm2-cv-summary-head">
                        <div className="ecm2-cv-summary-title">
                          <span>Verification</span>
                          {isTryAutoChecking ? (
                            <span className="ecm2-cv-ai-running">
                              <RefreshCw size={11} className="ecm2-cv-spin" /> Checking ({Math.max(0, Math.min(tryAutoCheckStep, 4))}/4)…
                            </span>
                          ) : (
                            <span className={`ecm2-cv-readiness-pill is-${activeVerification.readiness}`}>
                              {activeVerification.readinessLabel}
                            </span>
                          )}
                          {isAiScanningActive && !isTryAutoChecking && (
                            <span className="ecm2-cv-ai-running">
                              <RefreshCw size={11} className="ecm2-cv-spin" /> Checking…
                            </span>
                          )}
                        </div>
                        <div className="ecm2-cv-summary-actions">
                          {canRunAiForActive && !isTryMode && !activeAiResult && !isAiScanningActive && (
                            <button
                              type="button"
                              data-try-target="try-cert-verify"
                              className="ecm2-cv-ai-btn"
                              onClick={() => void runDocumentVerification(activeEntry, rawFileUrl)}
                            >
                              Verify Document
                            </button>
                          )}
                          <button
                            type="button"
                            className="ecm2-cv-summary-link"
                            onClick={() => setRightTab("validation")}
                          >
                            {isTryAutoChecking
                              ? `${Math.max(0, Math.min(tryAutoCheckStep, 4))}/4 verified`
                              : activeVerification.hasDocumentScan
                                ? `${activeVerification.passedCount}/${activeVerification.totalCount} matched`
                                : "View checks"}{" "}
                            <ChevronRight size={13} />
                          </button>
                        </div>
                      </div>
                      <ul className="ecm2-cv-summary-list">
                        {summaryChecks.slice(0, 4).map((chk, idx) => {
                          const pendingAuto = isTryAutoChecking && idx >= tryAutoCheckStep;
                          const activeAuto = isTryAutoChecking && idx === tryAutoCheckStep;
                          return (
                            <li
                              key={chk.id}
                              className={`tone-${pendingAuto ? "info" : chk.status}`}
                              style={{
                                opacity: pendingAuto ? (activeAuto ? 0.85 : 0.42) : 1,
                                transition: "opacity 220ms ease, transform 220ms ease",
                              }}
                            >
                              {pendingAuto ? (
                                <RefreshCw
                                  size={14}
                                  className={activeAuto ? "chk-ico info ecm2-cv-spin" : "chk-ico info"}
                                />
                              ) : chk.status === "pass" ? (
                                <CheckCircle2 size={15} className="chk-ico ok" />
                              ) : chk.status === "fail" ? (
                                <XCircle size={15} className="chk-ico fail" />
                              ) : chk.status === "warn" ? (
                                <AlertTriangle size={15} className="chk-ico warn" />
                              ) : (
                                <Info size={15} className="chk-ico info" />
                              )}
                              <span className="ecm2-cv-summary-row-text">
                                <strong>{chk.label}:</strong>{" "}
                                {pendingAuto ? (activeAuto ? "Checking…" : "Queued") : chk.found}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Inline Correction Request Box */}
                  {showCorrectionBox && (
                    <div className="ecm2-cv-fix-box">
                      <div className="ecm2-cv-fix-chips">
                        {[
                          "Missing signature",
                          "Expired certificate",
                          "Wrong state form",
                          "Invalid Tax ID",
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() =>
                              setCorrectionReason((prev) =>
                                prev.trim()
                                  ? `${prev.trim()}; ${chip}`
                                  : `${chip} — please upload a corrected certificate.`
                              )
                            }
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Describe what the buyer needs to fix..."
                        value={correctionReason}
                        onChange={(e) => setCorrectionReason(e.target.value)}
                      />
                      <div className="ecm2-cv-fix-acts">
                        <button
                          type="button"
                          className="ecm2-cv-btn-outline"
                          onClick={() => setShowCorrectionBox(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="ecm2-cv-btn-primary"
                          disabled={actionBusy}
                          onClick={() => void handleSubmitCorrection()}
                        >
                          {actionBusy ? "Sending…" : "Send Request"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bottom Action Bar */}
                  <div className="ecm2-cv-action-bar">
                    <button
                      type="button"
                      data-try-target={!previewModalOpen ? "try-cert-approve" : undefined}
                      className="ecm2-cv-btn-primary"
                      disabled={isApproveDisabled || isTryAutoChecking}
                      title={isTryAutoChecking ? "Auto-checking certificate…" : approveBlockedReason || undefined}
                      onClick={() => void handleApproveClick()}
                    >
                      <CheckCircle2 size={15} />
                      <span>
                        {isTryAutoChecking
                          ? "Auto-Checking…"
                          : activeEntry.cert?.reviewStatus === "approved"
                            ? "Approved"
                            : actionBusy
                              ? "Saving…"
                              : "Approve Certificate"}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="ecm2-cv-btn-outline"
                      disabled={!canReviewCerts || !activeEntry.cert || actionBusy}
                      onClick={openCorrectionWithSuggestedReason}
                    >
                      <MessageSquare size={15} />
                      <span>Request Changes</span>
                    </button>

                    <div className="ecm2-cv-menu-wrap" data-cv-menu>
                      <button
                        type="button"
                        className="ecm2-cv-btn-icon"
                        aria-label="More certificate options"
                        onClick={() => setShowInspectorMenu((v) => !v)}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                      {showInspectorMenu && (
                        <div className="ecm2-cv-dropdown is-right is-up">
                          {isSafeExternalHttpsUrl(dorPortal?.url) && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowInspectorMenu(false);
                                if (dorPortal?.url && isSafeExternalHttpsUrl(dorPortal.url)) {
                                  window.open(dorPortal.url, "_blank", "noopener,noreferrer");
                                }
                              }}
                            >
                              <ExternalLink size={13} /> Open DOR Portal
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setShowInspectorMenu(false);
                              void handleDownloadPdf(activeEntry);
                            }}
                          >
                            <Download size={13} /> Download PDF
                          </button>
                          {onDownloadDefensePacket && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowInspectorMenu(false);
                                void onDownloadDefensePacket(activeEntry.customer);
                              }}
                            >
                              <ShieldCheck size={13} /> Defense Packet (ZIP)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setShowInspectorMenu(false);
                              onOpenReviewModal(activeEntry.customer);
                            }}
                          >
                            <Maximize2 size={13} /> Full Review Panel
                          </button>
                          {canManageCustomers && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowInspectorMenu(false);
                                onEditCustomer(activeEntry.customer);
                              }}
                            >
                              <FileText size={13} /> Edit Customer
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {rightTab === "validation" && activeVerification && (
                <div className="ecm2-cv-val-stack">
                  {/* Verification Readiness Banner */}
                  <div className={`ecm2-cv-verify-banner is-${activeVerification.readiness}`}>
                    <div className="ecm2-cv-verify-banner-top">
                      <div className="ecm2-cv-verify-banner-title">
                        <ShieldCheck size={16} />
                        <span>Certificate Verification</span>
                        <span className={`ecm2-cv-readiness-pill is-${activeVerification.readiness}`}>
                          {activeVerification.readinessLabel}
                        </span>
                      </div>
                      {canRunAiForActive && (
                        activeAiResult && !isAiScanningActive ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              padding: "4px 9px",
                              borderRadius: "999px",
                              background: "#e7f5ec",
                              color: "#166534",
                              fontSize: "11px",
                              fontWeight: 700,
                              border: "1px solid #bbf7d0",
                            }}
                          >
                            <CheckCircle2 size={12} /> Verified
                          </span>
                        ) : (
                          <button
                            type="button"
                            data-try-target="try-cert-verify"
                            className="ecm2-cv-ai-btn"
                            disabled={isAiScanningActive}
                            onClick={() =>
                              void runDocumentVerification(activeEntry, rawFileUrl, {
                                forceRescan: false,
                              })
                            }
                          >
                            {isAiScanningActive ? "Checking…" : "Verify Document"}
                          </button>
                        )
                      )}
                    </div>
                    <p className="ecm2-cv-verify-banner-sub">{activeVerification.readinessSummary}</p>
                    <div className="ecm2-cv-verify-banner-meta">
                      <span>
                        {activeVerification.hasDocumentScan
                          ? `${activeVerification.passedCount} of ${activeVerification.totalCount} checks passed`
                          : "Document not verified yet"}
                      </span>
                      {activeVerification.scannedAt ? (
                        <span>Last checked {formatShortDate(activeVerification.scannedAt)}</span>
                      ) : canRunAiForActive ? (
                        <span>Run Verify Document to check the uploaded file</span>
                      ) : !activeEntry.cert ? (
                        <span>Upload a certificate to verify against this customer record</span>
                      ) : null}
                    </div>
                    {activeAiError && <p className="ecm2-cv-ai-err">{activeAiError}</p>}
                  </div>

                  {/* Record vs. Uploaded Certificate Field-by-Field Comparison */}
                  <div className="ecm2-cv-match-card">
                    <div className="ecm2-cv-summary-head">
                      <span className="ecm2-cv-summary-title">Record vs. Certificate Match</span>
                      <span className="ecm2-cv-match-legend">
                        {!activeVerification.hasDocumentScan
                          ? "Pending verification"
                          : activeVerification.blockerCount > 0
                          ? `${activeVerification.blockerCount} blocker${activeVerification.blockerCount === 1 ? "" : "s"}`
                          : activeVerification.warningCount > 0
                          ? `${activeVerification.warningCount} to confirm`
                          : "All matched"}
                      </span>
                    </div>
                    <div className="ecm2-cv-match-list">
                      {activeVerification.checks.map((chk) => {
                        const badgeLabel =
                          chk.badgeLabel ||
                          (chk.status === "pass"
                            ? "Match"
                            : chk.status === "fail"
                            ? "Mismatch"
                            : chk.status === "warn"
                            ? "Review"
                            : "Note");
                        return (
                          <div key={chk.id} className={`ecm2-cv-match-row is-${chk.status}`}>
                            <div className="ecm2-cv-match-row-head">
                              <span className="ecm2-cv-match-label">
                                {chk.status === "pass" ? (
                                  <CheckCircle2 size={14} className="chk-ico ok" />
                                ) : chk.status === "fail" ? (
                                  <XCircle size={14} className="chk-ico fail" />
                                ) : chk.status === "warn" ? (
                                  <AlertTriangle size={14} className="chk-ico warn" />
                                ) : (
                                  <Info size={14} className="chk-ico info" />
                                )}
                                <strong>{chk.label}</strong>
                              </span>
                              <span className={`ecm2-cv-match-pill is-${chk.status}`}>
                                {badgeLabel}
                              </span>
                            </div>
                            <div className="ecm2-cv-match-compare">
                              <div className="ecm2-cv-match-col">
                                <span className="ecm2-cv-match-col-k">Customer Record</span>
                                <span className="ecm2-cv-match-col-v">{chk.expected}</span>
                              </div>
                              <div className="ecm2-cv-match-col">
                                <span className="ecm2-cv-match-col-k">On Certificate</span>
                                <span className="ecm2-cv-match-col-v">{chk.found}</span>
                              </div>
                            </div>
                            <div className="ecm2-cv-match-foot">
                              <p className="ecm2-cv-match-detail">{chk.detail}</p>
                              {chk.portalUrl && isSafeExternalHttpsUrl(chk.portalUrl) && (
                                <button
                                  type="button"
                                  className="ecm2-cv-portal-link"
                                  onClick={() =>
                                    window.open(chk.portalUrl, "_blank", "noopener,noreferrer")
                                  }
                                >
                                  <ExternalLink size={12} />
                                  <span>{chk.portalLabel || "Verify on State Portal"}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {activeGoodFaithSheet && (
                    <div className="ecm2-cv-summary-card">
                      <div className="ecm2-cv-summary-head">
                        <span className="ecm2-cv-summary-title">
                          Good-Faith Checklist ({activeEntry.stateCode})
                        </span>
                        <span className="ecm2-cv-gf-count">
                          {activeGoodFaithSheet.mandatoryChecks.filter((it) => activeCheckedMap[it.id]).length}/
                          {activeGoodFaithSheet.mandatoryChecks.length}
                        </span>
                      </div>
                      <div className="ecm2-cv-gf-list">
                        {activeGoodFaithSheet.mandatoryChecks.map((item) => (
                          <label key={item.id} className="ecm2-cv-gf-item">
                            <input
                              type="checkbox"
                              disabled={!canReviewCerts || !activeEntry.cert}
                              checked={Boolean(activeCheckedMap[item.id])}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                const nextMap = {
                                  ...activeCheckedMap,
                                  [item.id]: checked,
                                };
                                setGoodFaithChecks((prev) => ({
                                  ...prev,
                                  [activeEntry.key]: nextMap,
                                }));
                                if (activeEntry.cert && onSaveGoodFaithChecks) {
                                  void onSaveGoodFaithChecks(activeEntry.customer, activeEntry.cert, nextMap);
                                }
                              }}
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeEntry.cert && (
                    <div className="ecm2-cv-action-bar">
                      <button
                        type="button"
                        data-try-target={!previewModalOpen ? "try-cert-approve" : undefined}
                        className="ecm2-cv-btn-primary"
                        disabled={isApproveDisabled}
                        title={approveBlockedReason || undefined}
                        onClick={() => void handleApproveClick()}
                      >
                        <CheckCircle2 size={15} />
                        <span>
                          {activeEntry.cert?.reviewStatus === "approved"
                            ? "Approved"
                            : actionBusy
                            ? "Saving…"
                            : "Approve Certificate"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ecm2-cv-btn-outline"
                        disabled={!canReviewCerts || !activeEntry.cert || actionBusy}
                        onClick={() => {
                          if (!correctionReason.trim() && activeVerification && issueCheckCount > 0) {
                            setCorrectionReason(activeVerification.suggestedCorrectionReason);
                          }
                          setRightTab("certificate");
                          setShowCorrectionBox(true);
                        }}
                      >
                        <MessageSquare size={15} />
                        <span>Request Changes</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {rightTab === "activity" && (
                <div className="ecm2-cv-timeline">
                  {activeTimeline.map((ev, idx) => (
                    <div key={ev.id} className="ecm2-cv-tl-row">
                      <div className="ecm2-cv-tl-rail">
                        <span className={`ecm2-cv-tl-dot ${idx === 0 ? "is-latest" : ""}`} />
                        {idx < activeTimeline.length - 1 && <span className="ecm2-cv-tl-line" />}
                      </div>
                      <div className="ecm2-cv-tl-body">
                        <div className="ecm2-cv-tl-head">
                          <strong>{ev.title}</strong>
                          <span>{ev.date}</span>
                        </div>
                        <p>{ev.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {rightTab === "notes" && (
                <div className="ecm2-cv-notes-stack">
                  <label htmlFor="cv-internal-notes">Internal Reviewer Notes</label>
                  <textarea
                    id="cv-internal-notes"
                    rows={6}
                    readOnly={!canManageCustomers}
                    placeholder={
                      canManageCustomers
                        ? "Add internal audit or renewal notes for your team (not visible to the buyer)..."
                        : "No internal notes added yet."
                    }
                    value={notesDraft}
                    onChange={(e) => {
                      if (canManageCustomers) setNotesDraft(e.target.value);
                    }}
                  />
                  <div className="ecm2-cv-notes-foot">
                    <span>
                      {canManageCustomers
                        ? "Only visible to your workspace team"
                        : "Read-only — ask an admin to edit internal notes"}
                    </span>
                    {canManageCustomers && onSaveNotes && (
                      <button
                        type="button"
                        className="ecm2-cv-btn-primary"
                        disabled={notesSaving}
                        onClick={() => void handleSaveNotesClick()}
                      >
                        {notesSaving ? "Saving…" : "Save Notes"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {previewModalOpen && activeEntry && resolvedFileUrl && (
        <div
          className="ecm2-cv-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewModalOpen(false);
          }}
        >
          <div
            className="ecm2-cv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cv-preview-modal-title"
          >
            <header className="ecm2-cv-modal-head">
              <div className="ecm2-cv-modal-ident">
                <span className="ecm2-cv-detail-ico" aria-hidden="true">
                  <Building2 size={18} />
                </span>
                <div className="ecm2-cv-modal-title-wrap">
                  <div className="ecm2-cv-modal-title-row">
                    <h2 id="cv-preview-modal-title">{activeEntry.customer.companyName}</h2>
                    <span className="ecm2-cv-modal-state-pill">{activeEntry.stateCode}</span>
                    {isTemplateFallback && (
                      <span className="ecm2-cv-modal-template-pill">Official Form Preview</span>
                    )}
                  </div>
                  <p className="ecm2-cv-modal-sub">
                    {activeEntry.formLabel} — {activeEntry.cert?.fileName || "Certificate document"}
                  </p>
                </div>
              </div>

              <div className="ecm2-cv-modal-head-acts">
                {isImageUrl && (
                  <div className="ecm2-cv-modal-zoom-grp" aria-label="Image zoom controls">
                    <button
                      type="button"
                      aria-label="Zoom out"
                      onClick={() => setModalZoomPct((z) => Math.max(50, z - 20))}
                    >
                      <Minus size={14} />
                    </button>
                    <span>{modalZoomPct}%</span>
                    <button
                      type="button"
                      aria-label="Zoom in"
                      onClick={() => setModalZoomPct((z) => Math.min(200, z + 20))}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="ecm2-cv-tool-btn"
                  onClick={() => void handleDownloadPdf(activeEntry)}
                >
                  <Download size={14} /> Download
                </button>
                {onDownloadDefensePacket && (
                  <button
                    type="button"
                    className="ecm2-cv-tool-btn"
                    onClick={() => void onDownloadDefensePacket(activeEntry.customer)}
                    title="Download SHA-256 verified Auditor Defense Packet (ZIP)"
                  >
                    <ShieldCheck size={14} /> Defense Packet
                  </button>
                )}
                <button
                  type="button"
                  className="ecm2-cv-tool-btn"
                  onClick={() => window.open(resolvedFileUrl, "_blank", "noopener,noreferrer")}
                >
                  <ExternalLink size={14} /> Open Tab
                </button>
                <button
                  type="button"
                  className="ecm2-cv-modal-close"
                  aria-label="Close full preview"
                  onClick={() => setPreviewModalOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
            </header>

            <div ref={modalBodyRef} className="ecm2-cv-modal-body" style={{ position: "relative" }}>
              <div
                ref={modalStageRef}
                className="ecm2-cv-modal-stage"
                style={{
                  position: "relative",
                  ...(isTryTargetEntry && isPdfUrl
                    ? {
                        aspectRatio: "8.5 / 11",
                        height: "100%",
                        width: "auto",
                        maxWidth: "100%",
                        margin: "0 auto",
                        flex: "none",
                      }
                    : {}),
                }}
              >
                {isPdfUrl ? (
                  <iframe
                    key={`modal-${resolvedFileUrl}`}
                    src={
                      isTryTargetEntry
                        ? `${resolvedFileUrl}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`
                        : `${resolvedFileUrl}#view=FitH`
                    }
                    title={activeEntry.cert?.fileName || "Full Certificate PDF Preview"}
                    className="ecm2-cv-modal-iframe"
                    onLoad={() => handleModalPreviewLoad(2500)}
                  />
                ) : isImageUrl ? (
                  <div className="ecm2-cv-modal-img-scroll">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolvedFileUrl}
                      alt={activeEntry.cert?.fileName || "Full Certificate Preview"}
                      className="ecm2-cv-modal-img"
                      style={{ width: `${modalZoomPct}%` }}
                      onLoad={() => handleModalPreviewLoad(500)}
                    />
                  </div>
                ) : (
                  <iframe
                    key={`modal-${resolvedFileUrl}`}
                    src={resolvedFileUrl}
                    title={activeEntry.cert?.fileName || "Full Certificate Preview"}
                    className="ecm2-cv-modal-iframe"
                    onLoad={() => handleModalPreviewLoad(2500)}
                  />
                )}
                {hasStartedTryChecks && modalPdfLoaded && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      pointerEvents: "none",
                      zIndex: 7,
                    }}
                  >
                    {Array.from({ length: tryAutoCheckStep }).map((_, prevIdx) => {
                      const spot = getCheckPdfSpot(getStepCheckId(prevIdx));
                      return (
                        <ellipse
                          key={`done-spot-${prevIdx}`}
                          cx={spot.cxPct}
                          cy={spot.cyPct}
                          rx={spot.rxPct}
                          ry={spot.ryPct}
                          fill="rgba(34, 197, 94, 0.05)"
                          stroke="rgba(34, 197, 94, 0.45)"
                          strokeWidth="0.6"
                          strokeDasharray="1.8 1.4"
                        />
                      );
                    })}
                    {(() => {
                      const spot = getCheckPdfSpot(getStepCheckId(tryAutoCheckStep));
                      return (
                        <ellipse
                          key={`active-spot-${tryAutoCheckStep}`}
                          cx={spot.cxPct}
                          cy={spot.cyPct}
                          rx={spot.rxPct}
                          ry={spot.ryPct}
                          fill="rgba(34, 197, 94, 0.11)"
                          stroke="#16a34a"
                          strokeWidth="1.05"
                          strokeLinecap="round"
                          style={{
                            strokeDasharray: 200,
                            animation: "ecmMarkerDraw 1400ms ease-out forwards",
                          }}
                        />
                      );
                    })()}
                  </svg>
                )}
                {isTryAutoChecking && (
                  <>
                    <div
                      style={{
                        position: "absolute",
                        left: "50%",
                        bottom: "16px",
                        transform: "translateX(-50%)",
                        maxWidth: "calc(100% - 28px)",
                        background: "rgba(25, 59, 37, 0.92)",
                        backdropFilter: "blur(10px)",
                        WebkitBackdropFilter: "blur(10px)",
                        color: "#ffffff",
                        border: "1px solid rgba(134, 239, 172, 0.45)",
                        borderRadius: "999px",
                        padding: "7px 14px",
                        fontSize: "12px",
                        fontWeight: 700,
                        boxShadow: "0 10px 26px rgba(15, 29, 21, 0.35)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "7px",
                        zIndex: 9,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <RefreshCw size={12} className="ecm2-cv-spin" />
                      <span>
                        {!modalPdfLoaded
                          ? "Loading certificate PDF…"
                          : tryAutoCheckStep < 0
                            ? "Certificate loaded — starting verification…"
                            : tryAutoCheckStep < summaryChecks.length
                            ? `Checking ${tryAutoCheckStep + 1} of ${totalTrySteps}: ${summaryChecks[tryAutoCheckStep].label}`
                            : gfChecks[tryAutoCheckStep - verifyStepCount]
                              ? `Good-Faith Check ${tryAutoCheckStep - verifyStepCount + 1} of ${gfChecks.length}: ${gfChecks[tryAutoCheckStep - verifyStepCount]?.label}`
                              : "Checking certificate details…"}
                      </span>
                    </div>
                    <style>{`@keyframes ecmMarkerDraw { from { stroke-dashoffset: 200; opacity: 0.35; } to { stroke-dashoffset: 0; opacity: 1; } }`}</style>
                  </>
                )}
              </div>

              {hasStartedTryChecks && modalPdfLoaded && connectorLineCoords && (
                <svg
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    pointerEvents: "none",
                    zIndex: 15,
                  }}
                >
                  <path
                    d={`M ${connectorLineCoords.x1} ${connectorLineCoords.y1} C ${connectorLineCoords.x1 + 36} ${connectorLineCoords.y1}, ${connectorLineCoords.x2 - 36} ${connectorLineCoords.y2}, ${connectorLineCoords.x2} ${connectorLineCoords.y2}`}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth="2.2"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                  />
                  <circle cx={connectorLineCoords.x1} cy={connectorLineCoords.y1} r="4" fill="#16a34a" />
                  <circle cx={connectorLineCoords.x2} cy={connectorLineCoords.y2} r="4" fill="#16a34a" />
                </svg>
              )}

              <aside className="ecm2-cv-modal-side" aria-label="Certificate Details and Verification">
                <div ref={modalSideScrollRef} className="ecm2-cv-modal-side-scroll">
                  <dl className="ecm2-cv-meta-list">
                    <div className="ecm2-cv-meta-row">
                      <dt>Certificate No.</dt>
                      <dd className="ecm2-cv-meta-copy">
                        <strong>{activeEntry.certNumber}</strong>
                        {activeEntry.certNumber && activeEntry.certNumber !== "—" && (
                          <button
                            type="button"
                            aria-label="Copy certificate number"
                            onClick={() => {
                              void navigator.clipboard?.writeText(activeEntry.certNumber);
                              onToast(`Copied ${activeEntry.certNumber}`);
                            }}
                          >
                            <Copy size={13} />
                          </button>
                        )}
                      </dd>
                    </div>
                    <div className="ecm2-cv-meta-row">
                      <dt>Form Type</dt>
                      <dd>{activeEntry.formLabel}</dd>
                    </div>
                    <div className="ecm2-cv-meta-row">
                      <dt>State</dt>
                      <dd>{activeEntry.stateCode}</dd>
                    </div>
                    <div className="ecm2-cv-meta-row">
                      <dt>Expiration</dt>
                      <dd className="ecm2-cv-meta-date">
                        <span>
                          {activeEntry.expirationDate
                            ? formatShortDate(activeEntry.expirationDate)
                            : activeEntry.cert
                            ? "Blanket"
                            : "—"}
                        </span>
                        <Calendar size={14} color="#64748b" />
                      </dd>
                    </div>
                    <div className="ecm2-cv-meta-row">
                      <dt>Nexus Status</dt>
                      <dd>
                        <span
                          className={`ecm2-cv-nexus-pill ${
                            activeEntry.nexusStatus === "in_nexus" ? "is-active" : ""
                          }`}
                        >
                          <CheckCircle2 size={12} />
                          {activeEntry.nexusStatus === "in_nexus"
                            ? "Active"
                            : activeEntry.nexusStatus === "no_sales_tax"
                            ? "No Tax"
                            : "Inactive"}
                        </span>
                      </dd>
                    </div>
                  </dl>

                  {activeVerification && (
                    <div className="ecm2-cv-summary-card" data-try-target="try-modal-verification">
                      <div className="ecm2-cv-summary-head">
                        <div className="ecm2-cv-summary-title">
                          <span>Verification</span>
                          {isTryAutoChecking && tryAutoCheckStep < verifyStepCount ? (
                            <span className="ecm2-cv-ai-running">
                              <RefreshCw size={11} className="ecm2-cv-spin" /> Checking ({Math.max(0, Math.min(tryAutoCheckStep, summaryChecks.length))}/{summaryChecks.length})…
                            </span>
                          ) : (
                            <span className={`ecm2-cv-readiness-pill is-${activeVerification.readiness}`}>
                              {activeVerification.readinessLabel}
                            </span>
                          )}
                        </div>
                        {!(isTryAutoChecking && tryAutoCheckStep < verifyStepCount) && (canRunAiForActive || isTryMode) && (
                          (activeAiResult || isTryMode) && !isAiScanningActive ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "4px 9px",
                                borderRadius: "999px",
                                background: "#e7f5ec",
                                color: "#166534",
                                fontSize: "11px",
                                fontWeight: 700,
                                border: "1px solid #bbf7d0",
                              }}
                            >
                              <CheckCircle2 size={12} /> Verified
                            </span>
                          ) : canRunAiForActive ? (
                            <button
                              type="button"
                              className="ecm2-cv-ai-btn"
                              disabled={isAiScanningActive}
                              onClick={() =>
                                void runDocumentVerification(activeEntry, rawFileUrl, {
                                  forceRescan: false,
                                })
                              }
                            >
                              {isAiScanningActive ? "Checking…" : "Verify Document"}
                            </button>
                          ) : null
                        )}
                      </div>
                      <ul className="ecm2-cv-summary-list">
                        {summaryChecks.map((chk, idx) => {
                          const pendingAuto = isTryAutoChecking && idx >= tryAutoCheckStep;
                          const activeAuto = isTryAutoChecking && idx === tryAutoCheckStep;
                          const justMatched = isTryAutoChecking && idx < tryAutoCheckStep;
                          return (
                            <li
                              key={chk.id}
                              data-try-target={activeAuto ? "try-modal-active-check" : undefined}
                              className={`tone-${pendingAuto ? "info" : chk.status}`}
                              style={{
                                padding: "6px 8px",
                                borderRadius: "8px",
                                background: activeAuto
                                  ? "#edf7f0"
                                  : justMatched
                                    ? "rgba(237, 247, 240, 0.45)"
                                    : "transparent",
                                border: activeAuto
                                  ? "1.5px solid #1e6b45"
                                  : "1px solid transparent",
                                opacity: pendingAuto ? (activeAuto ? 1 : 0.36) : 1,
                                transform: activeAuto ? "translateX(2px)" : "none",
                                transition: "all 320ms cubic-bezier(0.22, 1, 0.36, 1)",
                              }}
                            >
                              {pendingAuto ? (
                                <RefreshCw
                                  size={14}
                                  className={activeAuto ? "chk-ico ok ecm2-cv-spin" : "chk-ico info"}
                                />
                              ) : chk.status === "pass" ? (
                                <CheckCircle2 size={15} className="chk-ico ok" />
                              ) : chk.status === "fail" ? (
                                <XCircle size={15} className="chk-ico fail" />
                              ) : chk.status === "warn" ? (
                                <AlertTriangle size={15} className="chk-ico warn" />
                              ) : (
                                <Info size={15} className="chk-ico info" />
                              )}
                              <span className="ecm2-cv-summary-row-text" style={{ flex: 1 }}>
                                <strong>{chk.label}:</strong>{" "}
                                {pendingAuto ? (activeAuto ? "Checking…" : "Queued") : chk.found}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {activeGoodFaithSheet && (
                    <div className="ecm2-cv-summary-card" data-try-target="try-modal-goodfaith">
                      <div className="ecm2-cv-summary-head">
                        <span className="ecm2-cv-summary-title">
                          Good-Faith Checklist ({activeEntry.stateCode})
                        </span>
                        {isTryAutoChecking && tryAutoCheckStep >= verifyStepCount ? (
                          <span className="ecm2-cv-ai-running">
                            <RefreshCw size={11} className="ecm2-cv-spin" /> Checking (
                            {activeGoodFaithSheet.mandatoryChecks.filter((it) => activeCheckedMap[it.id]).length}/
                            {activeGoodFaithSheet.mandatoryChecks.length})…
                          </span>
                        ) : (
                          <span className="ecm2-cv-gf-count">
                            {activeGoodFaithSheet.mandatoryChecks.filter((it) => activeCheckedMap[it.id]).length}/
                            {activeGoodFaithSheet.mandatoryChecks.length}
                          </span>
                        )}
                      </div>
                      <div className="ecm2-cv-gf-list">
                        {activeGoodFaithSheet.mandatoryChecks.map((item, gfIdx) => {
                          const stepIndex = verifyStepCount + gfIdx;
                          const activeGf = isTryAutoChecking && tryAutoCheckStep === stepIndex;
                          const pendingGf = isTryAutoChecking && tryAutoCheckStep <= stepIndex;
                          const checkedGf = Boolean(activeCheckedMap[item.id]);
                          return (
                            <label
                              key={item.id}
                              data-try-target={activeGf ? "try-modal-active-check" : undefined}
                              className="ecm2-cv-gf-item"
                              style={{
                                padding: "7px 9px",
                                borderRadius: "8px",
                                background: activeGf
                                  ? "#edf7f0"
                                  : checkedGf
                                    ? "rgba(237, 247, 240, 0.45)"
                                    : "transparent",
                                border: activeGf
                                  ? "1.5px solid #1e6b45"
                                  : "1px solid transparent",
                                opacity: pendingGf && !activeGf ? 0.42 : 1,
                                transform: activeGf ? "translateX(2px)" : "none",
                                transition: "all 300ms cubic-bezier(0.22, 1, 0.36, 1)",
                              }}
                            >
                              {activeGf ? (
                                <RefreshCw size={14} className="chk-ico ok ecm2-cv-spin" style={{ flexShrink: 0, marginTop: "2px" }} />
                              ) : (
                                <input
                                  type="checkbox"
                                  disabled={!canReviewCerts || !activeEntry.cert || isTryAutoChecking}
                                  checked={checkedGf}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    const nextMap = {
                                      ...activeCheckedMap,
                                      [item.id]: checked,
                                    };
                                    setGoodFaithChecks((prev) => ({
                                      ...prev,
                                      [activeEntry.key]: nextMap,
                                    }));
                                    if (activeEntry.cert && onSaveGoodFaithChecks) {
                                      void onSaveGoodFaithChecks(activeEntry.customer, activeEntry.cert, nextMap);
                                    }
                                  }}
                                />
                              )}
                              <span>{item.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {showCorrectionBox && (
                    <div className="ecm2-cv-fix-box">
                      <div className="ecm2-cv-fix-chips">
                        {[
                          "Missing signature",
                          "Expired certificate",
                          "Wrong state form",
                          "Invalid Tax ID",
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() =>
                              setCorrectionReason((prev) =>
                                prev.trim()
                                  ? `${prev.trim()}; ${chip}`
                                  : `${chip} — please upload a corrected certificate.`
                              )
                            }
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Describe what the buyer needs to fix..."
                        value={correctionReason}
                        onChange={(e) => setCorrectionReason(e.target.value)}
                      />
                      <div className="ecm2-cv-fix-acts">
                        <button
                          type="button"
                          className="ecm2-cv-btn-outline"
                          onClick={() => setShowCorrectionBox(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="ecm2-cv-btn-primary"
                          disabled={actionBusy}
                          onClick={() => void handleSubmitCorrection()}
                        >
                          {actionBusy ? "Sending…" : "Send Request"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="ecm2-cv-modal-side-foot">
                  <button
                    type="button"
                    data-try-target={previewModalOpen ? "try-cert-approve" : undefined}
                    className="ecm2-cv-btn-primary"
                    disabled={isApproveDisabled || isTryAutoChecking}
                    title={isTryAutoChecking ? "Checking certificate details…" : approveBlockedReason || undefined}
                    onClick={() => void handleApproveClick()}
                  >
                    <CheckCircle2 size={15} />
                    <span>
                      {isTryAutoChecking
                        ? `Checking (${Math.max(0, Math.min(tryAutoCheckStep, totalTrySteps))}/${totalTrySteps})…`
                        : activeEntry.cert?.reviewStatus === "approved"
                          ? "Approved"
                          : actionBusy
                            ? "Saving…"
                            : "Approve Certificate"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ecm2-cv-btn-outline"
                    disabled={!canReviewCerts || !activeEntry.cert || actionBusy || isTryAutoChecking}
                    onClick={openCorrectionWithSuggestedReason}
                  >
                    <MessageSquare size={15} />
                    <span>Request Changes</span>
                  </button>
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}

      {isTryMode && (
        <EcmTryLiveScanOverlay
          open={showSampleScanAnim}
          buyerName={TRY_HANDWRITTEN_SAMPLE_PDF.buyerName}
          formNumber={TRY_HANDWRITTEN_SAMPLE_PDF.formNumber}
          stateCode={TRY_HANDWRITTEN_SAMPLE_PDF.stateCode}
          taxId={TRY_HANDWRITTEN_SAMPLE_PDF.taxId}
          signerName={TRY_HANDWRITTEN_SAMPLE_PDF.signerName}
          fileName={TRY_HANDWRITTEN_SAMPLE_PDF.fileName}
          onComplete={() => {
            setShowSampleScanAnim(false);
            const targetCustomer =
              ws.customers.find((c) => c.companyName === TRY_HANDWRITTEN_SAMPLE_PDF.buyerName) ||
              ws.customers.find((c) => !c.certificate) ||
              activeEntry?.customer ||
              ws.customers[0];
            if (!targetCustomer || !onUploadDemoCertificate) return;
            const scannedAt = new Date().toISOString();
            onUploadDemoCertificate({
              customer: targetCustomer,
              fileName: TRY_HANDWRITTEN_SAMPLE_PDF.fileName,
              mimeType: TRY_HANDWRITTEN_SAMPLE_PDF.mimeType,
              fileSizeBytes: TRY_HANDWRITTEN_SAMPLE_PDF.fileSizeBytes,
              fileDataUrl: TRY_HANDWRITTEN_SAMPLE_PDF.url,
              extracted: {
                buyerLegalName: TRY_HANDWRITTEN_SAMPLE_PDF.buyerName,
                stateCode: TRY_HANDWRITTEN_SAMPLE_PDF.stateCode,
                exemptionType: "resale",
                formNumber: TRY_HANDWRITTEN_SAMPLE_PDF.formNumber,
                taxId: TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
                signedDate: TRY_HANDWRITTEN_SAMPLE_PDF.signedDate,
                expirationDate: TRY_HANDWRITTEN_SAMPLE_PDF.expirationDate,
                hasSignature: true,
                isExemptionDocument: true,
                isBlankForm: false,
                confidence: TRY_HANDWRITTEN_SAMPLE_PDF.confidence,
                scannedAt,
              },
            });
            setRightTab("validation");
            onToast?.(
              `Verified ${TRY_HANDWRITTEN_SAMPLE_PDF.stateCode} ${TRY_HANDWRITTEN_SAMPLE_PDF.formNumber}. Ready to approve.`
            );
          }}
        />
      )}

      {showApprovalConfetti && (
        <canvas
          ref={confettiCanvasRef}
          aria-hidden="true"
          style={{
            position: "fixed",
            inset: 0,
            width: "100vw",
            height: "100vh",
            pointerEvents: "none",
            zIndex: 10090,
          }}
        />
      )}
    </div>
  );
}
