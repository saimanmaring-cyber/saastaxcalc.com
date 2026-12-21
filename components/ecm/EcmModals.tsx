"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { X, CheckCircle2, AlertTriangle, Mail, FileText, Upload, ExternalLink, Download, Copy, Check, ShieldCheck, Info, Search, ChevronRight } from "lucide-react";
import {
  ALL_US_STATES_51,
  EcmCampaign,
  EcmCampaignRecipient,
  EcmCustomer,
  getCustomerCertificates,
  EcmDeliveryStatus,
  EcmEmailLog,
  EcmExemptionType,
  EcmNexusStateDetail,
  EcmWorkspaceState,
  EXEMPTION_TYPE_LABELS,
  US_STATES,
} from "@/lib/ecm/ecmTypes";
import {
  formatCertificateValidity,
  computeCustomerStateCoverage,
  evaluateMultiStateFormAcceptance,
  getStateComplianceRule,
  getStateReviewerCheatSheet,
  getStateVerifyInfo,
  normalizeUsStateCode,
} from "@/lib/ecm/ecmStateRules";
import { extractPdfCustomersInCloud } from "@/lib/ecm/ecmWorkflow";
import { buildCleanCsv } from "@/lib/ecm/ecmExport";
import { getActiveOrg } from "@/lib/ecm/ecmSession";

function allowDesktopAutoFocus(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth <= 1024) return false;
  if (window.matchMedia?.("(pointer: coarse)").matches) return false;
  if (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) return false;
  return true;
}

interface AddCustomerModalProps {
  onClose: () => void;
  onAdd: (data: {
    customerCode?: string;
    companyName: string;
    contactName: string;
    contactEmail: string;
    ccEmails?: string;
    stateCode: string;
    additionalStates?: string;
    exemptionType: EcmExemptionType;
    labels?: string;
    internalNotes?: string;
    sendEmailNow: boolean;
  }) => void;
  tryAutoFill?: {
    customerCode: string;
    companyName: string;
    contactName: string;
    contactEmail: string;
    stateCode: string;
    exemptionType: EcmExemptionType;
  };
  onTryStepChange?: (step: 1 | 2 | 3) => void;
}

export function AddCustomerModal({
  onClose,
  onAdd,
  tryAutoFill,
  onTryStepChange,
}: AddCustomerModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [errorMsg, setErrorMsg] = useState("");

  const [customerCode, setCustomerCode] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [ccEmails, setCcEmails] = useState("");
  const [stateCode, setStateCode] = useState("CA");
  const [additionalStates, setAdditionalStates] = useState("");
  const [exemptionType, setExemptionType] = useState<EcmExemptionType>("resale");
  const [labels, setLabels] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [sendEmailNow, setSendEmailNow] = useState(!tryAutoFill);

  const onTryStepChangeRef = useRef(onTryStepChange);
  onTryStepChangeRef.current = onTryStepChange;

  // Notify Try Mode guide whenever the modal step changes
  useEffect(() => {
    if (!tryAutoFill) return;
    onTryStepChangeRef.current?.(step);
  }, [step, tryAutoFill]);

  // Live animated auto-fill in Try Mode so the user watches demo fields fill cleanly on screen
  useEffect(() => {
    if (!tryAutoFill) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const typeField = (
      fullText: string,
      setter: (val: string) => void,
      startDelayMs: number,
      charIntervalMs = 22
    ) => {
      for (let i = 1; i <= fullText.length; i++) {
        timers.push(
          setTimeout(() => {
            if (!cancelled) setter(fullText.slice(0, i));
          }, startDelayMs + i * charIntervalMs)
        );
      }
    };

    if (step === 1 && !companyName) {
      setStateCode(tryAutoFill.stateCode);
      typeField(tryAutoFill.companyName, setCompanyName, 180, 36);
      typeField(tryAutoFill.customerCode, setCustomerCode, 1150, 40);
    } else if (step === 2 && !contactEmail) {
      typeField(tryAutoFill.contactName, setContactName, 180, 38);
      typeField(tryAutoFill.contactEmail, setContactEmail, 760, 34);
    } else if (step === 3) {
      setExemptionType(tryAutoFill.exemptionType);
      setSendEmailNow(false);
      if (!additionalStates && !labels && !internalNotes) {
        typeField("TX, NY, FL", setAdditionalStates, 220, 44);
        typeField("ENTERPRISE, SAAS", setLabels, 820, 40);
        typeField("Verified California resale buyer", setInternalNotes, 1620, 34);
      }
    }

    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [step, tryAutoFill]);

  const goToStep2 = () => {
    if (!companyName.trim()) {
      setErrorMsg("Please enter the company legal name before proceeding.");
      return;
    }
    setErrorMsg("");
    setStep(2);
  };

  const goToStep3 = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setErrorMsg("Please enter a valid primary contact email before proceeding.");
      return;
    }
    setErrorMsg("");
    setStep(3);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setStep(1);
      setErrorMsg("Please enter the company legal name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setStep(2);
      setErrorMsg("Please enter a valid primary contact email.");
      return;
    }
    if (ccEmails.trim()) {
      const invalidCc = ccEmails
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .find((addr) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr));
      if (invalidCc) {
        setStep(2);
        setErrorMsg(`Invalid CC email address: ${invalidCc}`);
        return;
      }
    }
    onAdd({
      customerCode: customerCode.trim() || undefined,
      companyName: companyName.trim(),
      contactName: contactName.trim(),
      contactEmail: contactEmail.trim().toLowerCase(),
      ccEmails: ccEmails.trim() || undefined,
      stateCode,
      additionalStates: additionalStates.trim() || undefined,
      exemptionType,
      labels: labels.trim() || undefined,
      internalNotes: internalNotes.trim() || undefined,
      sendEmailNow,
    });
    onClose();
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header matching homepage panel header */}
        <div className="ecm-modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h3 className="ecm-modal-head-title">Add Tax-Exempt Customer</h3>
            <span className="ecm-modal-head-step">Step {step} of 3</span>
          </div>
          <button
            type="button"
            className="ecm-modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Step Navigation Bar */}
        <div className="ecm-step-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            className={`ecm-step-btn ${step === 1 ? "active" : step > 1 ? "completed" : ""}`}
            onClick={() => {
              setErrorMsg("");
              setStep(1);
            }}
          >
            <span className="ecm-step-badge">{step > 1 ? "✓" : "1"}</span>
            <span>Company</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            className={`ecm-step-btn ${step === 2 ? "active" : step > 2 ? "completed" : ""}`}
            onClick={() => {
              if (companyName.trim()) {
                setErrorMsg("");
                setStep(2);
              } else {
                setErrorMsg("Please enter company name first.");
              }
            }}
          >
            <span className="ecm-step-badge">{step > 2 ? "✓" : "2"}</span>
            <span>Contact</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 3}
            className={`ecm-step-btn ${step === 3 ? "active" : ""}`}
            onClick={() => {
              if (!companyName.trim()) {
                setStep(1);
                setErrorMsg("Please enter company name first.");
              } else if (!contactEmail.trim() || !contactEmail.includes("@")) {
                setStep(2);
                setErrorMsg("Please enter a valid contact email.");
              } else {
                setErrorMsg("");
                setStep(3);
              }
            }}
          >
            <span className="ecm-step-badge">3</span>
            <span>Exemption &amp; Send</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div className="ecm-modal-scroll">
            {errorMsg && (
              <div className="ecm-field-error" role="alert">
                • {errorMsg}
              </div>
            )}

            {/* STEP 1: Company Profile */}
            {step === 1 && (
              <div className="ecm-step-pane">
                <div className="ecm-field">
                  <label htmlFor="add-co" className="ecm-field-label">
                    <span>Company Legal Name <span className="ecm-field-req">*</span></span>
                    <span className="ecm-field-badge">Required</span>
                  </label>
                  <input
                    id="add-co"
                    required
                    autoFocus={!tryAutoFill && allowDesktopAutoFocus()}
                    className="ecm-control-input"
                    placeholder="e.g. Vertex Cloud Systems LLC"
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                  />
                  <span className="ecm-field-hint">
                    Official business entity name matching tax records or W-9.
                  </span>
                </div>

                <div className="ecm-field">
                  <label htmlFor="add-code" className="ecm-field-label">
                    <span>Customer Code / ERP ID</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="add-code"
                    className="ecm-control-input"
                    placeholder="e.g. CUS-1042 or NS-884"
                    value={customerCode}
                    onChange={(e) => setCustomerCode(e.target.value)}
                  />
                  <span className="ecm-field-hint">
                    Unique identifier in your CRM, NetSuite, Stripe, or QuickBooks.
                  </span>
                </div>

                <div className="ecm-field">
                  <label htmlFor="add-state" className="ecm-field-label">
                    <span>Primary Tax State <span className="ecm-field-req">*</span></span>
                  </label>
                  <select
                    id="add-state"
                    className="ecm-control-select"
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                  >
                    {US_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.code} — {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* STEP 2: Contact & Notification Recipients */}
            {step === 2 && (
              <div className="ecm-step-pane">
                <div className="ecm-field">
                  <label htmlFor="add-contact" className="ecm-field-label">
                    <span>Primary Contact Name</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="add-contact"
                    autoFocus={!tryAutoFill && allowDesktopAutoFocus()}
                    className="ecm-control-input"
                    placeholder="e.g. Accounts Payable / Sarah Miller"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </div>

                <div className="ecm-field">
                  <label htmlFor="add-email" className="ecm-field-label">
                    <span>Primary Email <span className="ecm-field-req">*</span></span>
                    <span className="ecm-field-badge">Required</span>
                  </label>
                  <input
                    id="add-email"
                    type="email"
                    required
                    className="ecm-control-input"
                    placeholder="ap@customer.com"
                    value={contactEmail}
                    onChange={(e) => {
                      setContactEmail(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                  />
                  <span className="ecm-field-hint">
                    Recipient who will receive the exemption certificate request.
                  </span>
                </div>

                <div className="ecm-field">
                  <label htmlFor="add-cc" className="ecm-field-label">
                    <span>CC Notification Emails</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="add-cc"
                    type="text"
                    className="ecm-control-input"
                    placeholder="tax@customer.com, controller@customer.com"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                  />
                  <span className="ecm-field-hint">
                    Comma-separated. CC recipients receive copies of upload emails &amp; reminder notices.
                  </span>
                </div>
              </div>
            )}

            {/* STEP 3: Exemption Rules & Dispatch */}
            {step === 3 && (
              <div className="ecm-step-pane">
                <div className="ecm-field">
                  <label htmlFor="add-type" className="ecm-field-label">
                    <span>Exemption Type <span className="ecm-field-req">*</span></span>
                  </label>
                  <select
                    id="add-type"
                    className="ecm-control-select"
                    value={exemptionType}
                    onChange={(e) => setExemptionType(e.target.value as EcmExemptionType)}
                  >
                    {Object.entries(EXEMPTION_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label} ({v.defaultForm})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ecm-field">
                  <label htmlFor="add-extra-states" className="ecm-field-label">
                    <span>Additional Covered States</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="add-extra-states"
                    type="text"
                    className="ecm-control-input"
                    placeholder="Multi-state / MTC: e.g. TX, NY, FL"
                    value={additionalStates}
                    onChange={(e) => setAdditionalStates(e.target.value)}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                  <div className="ecm-field">
                    <label htmlFor="add-labels" className="ecm-field-label">
                      <span>Labels / Tags</span>
                    </label>
                    <input
                      id="add-labels"
                      type="text"
                      className="ecm-control-input"
                      placeholder="e.g. VIP, DROP SHIP"
                      value={labels}
                      onChange={(e) => setLabels(e.target.value)}
                    />
                  </div>
                  <div className="ecm-field">
                    <label htmlFor="add-notes" className="ecm-field-label">
                      <span>Internal Notes</span>
                      <span className="ecm-field-badge">Staff Only</span>
                    </label>
                    <input
                      id="add-notes"
                      type="text"
                      className="ecm-control-input"
                      placeholder="Staff-only note"
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                    />
                  </div>
                </div>

                {/* Mini Summary Card */}
                <div className="ecm-mini-summary">
                  <strong>Summary:</strong> Adding <strong>{companyName}</strong> ({stateCode}) · Primary Email: <strong>{contactEmail}</strong>
                </div>

                {/* Dispatch Checkbox */}
                <label className="ecm-dispatch-card">
                  <input
                    type="checkbox"
                    className="ecm-dispatch-checkbox"
                    checked={sendEmailNow}
                    onChange={(e) => setSendEmailNow(e.target.checked)}
                  />
                  <div className="ecm-dispatch-label">
                    <span className="ecm-dispatch-title">
                      Send exemption certificate request email now
                    </span>
                    <span className="ecm-dispatch-sub">
                      Emails the primary contact a link to complete and sign their certificate.
                    </span>
                  </div>
                </label>
              </div>
            )}
          </div>

          {/* Footer Bar with Homepage Buttons */}
          <div className="ecm-modal-foot">
            {step === 1 ? (
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setErrorMsg("");
                  setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : 1));
                }}
              >
                ← Back
              </button>
            )}

            <div className="ecm-foot-actions">
              {step === 1 && (
                <button
                  type="button"
                  data-try-target="try-modal-next-1"
                  className="btn-primary"
                  onClick={goToStep2}
                >
                  Next: Contact Info →
                </button>
              )}
              {step === 2 && (
                <button
                  type="button"
                  data-try-target="try-modal-next-2"
                  className="btn-primary"
                  onClick={goToStep3}
                >
                  Next: Exemption Rules →
                </button>
              )}
              {step === 3 && (
                <button
                  type="submit"
                  data-try-target="try-save-customer"
                  className="btn-primary"
                >
                  Save Customer
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function parseCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function detectHeaderIndex(headers: string[], patterns: RegExp[]): number {
  const normalized = headers.map((h) => h.toLowerCase().trim());
  for (const pat of patterns) {
    const idx = normalized.findIndex((h) => pat.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

function normalizeExemptionType(raw: string, fallback: EcmExemptionType): EcmExemptionType {
  const v = raw.toLowerCase().trim();
  if (!v) return fallback;
  const exact = Object.keys(EXEMPTION_TYPE_LABELS) as EcmExemptionType[];
  if (exact.includes(v as EcmExemptionType)) return v as EcmExemptionType;
  if (v.includes("direct") || v.includes("230-d") || v.includes("5m")) return "ca_direct_pay_5m";
  if (v.includes("r&d") || v.includes("rd") || v.includes("230-m")) return "ca_rd_partial";
  if (v.includes("msa") || v.includes("negotiated")) return "co_negotiated_msa";
  if (v.includes("nonprofit") || v.includes("501") || v.includes("charity")) return "nonprofit";
  if (v.includes("gov") || v.includes("school") || v.includes("public")) return "government";
  if (v.includes("mpu") || v.includes("multiple")) return "mpu_software";
  if (v.includes("resale") || v.includes("wholesale")) return "resale";
  return fallback;
}

interface CsvImportModalProps {
  existingCustomers?: EcmCustomer[];
  onClose: () => void;
  onImport: (
    rows: {
      customerCode?: string;
      companyName: string;
      contactName: string;
      contactEmail: string;
      ccEmails?: string;
      stateCode: string;
      additionalStates?: string[];
      exemptionType: EcmExemptionType;
      labels?: string;
      existingExpiryDate?: string;
      existingTaxId?: string;
    }[],
    autoSendEmails: boolean,
    duplicateMode?: "skip" | "update"
  ) => void;
  initialShowPaste?: boolean;
  initialCsvText?: string;
  initialFileName?: string | null;
}

export function CsvImportModal({
  existingCustomers = [],
  onClose,
  onImport,
  initialShowPaste = false,
  initialCsvText = "",
  initialFileName = null,
}: CsvImportModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(() => (initialCsvText.trim() ? 2 : 1));
  const [csvText, setCsvText] = useState(initialCsvText);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(initialFileName);
  const [showPasteBox, setShowPasteBox] = useState(initialShowPaste);
  const [showOptionalCols, setShowOptionalCols] = useState(false);
  const [autoSend, setAutoSend] = useState(false);
  const [defaultType, setDefaultType] = useState<EcmExemptionType>("buyer_select");
  const [onlyTaxExempt, setOnlyTaxExempt] = useState(true);
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");

  const parsed = React.useMemo(() => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return { headers: [] as string[], dataRows: [] as string[][] };
    const headers = parseCsvRow(lines[0]);
    const dataRows = lines.slice(1).map(parseCsvRow);
    return { headers, dataRows };
  }, [csvText]);

  const [colCode, setColCode] = useState<number>(-1);
  const [colCompany, setColCompany] = useState<number>(-1);
  const [colEmail, setColEmail] = useState<number>(-1);
  const [colCc, setColCc] = useState<number>(-1);
  const [colState, setColState] = useState<number>(-1);
  const [colFallbackState, setColFallbackState] = useState<number>(-1);
  const [colTaxStatus, setColTaxStatus] = useState<number>(-1);
  const [colContact, setColContact] = useState<number>(-1);
  const [colType, setColType] = useState<number>(-1);
  const [colLabels, setColLabels] = useState<number>(-1);
  const [colExpiry, setColExpiry] = useState<number>(-1);
  const [colTaxId, setColTaxId] = useState<number>(-1);

  const [prevHeadersKey, setPrevHeadersKey] = useState<string>("");
  const headersKey = parsed.headers.join("\0");
  if (headersKey !== prevHeadersKey) {
    setPrevHeadersKey(headersKey);
    const h = parsed.headers;
    if (h.length > 0) {
      setColCode(detectHeaderIndex(h, [/^id$/, /customer.?code/, /account.?id/, /erp.?id/, /^code$/, /customer.?id/, /external.?id/]));
      setColCompany(
        detectHeaderIndex(h, [/^company/, /^customer$/, /^customer.?name$/, /^organization/, /^account.?name$/, /^contactname/, /^name$/, /^description$/])
      );
      setColEmail(detectHeaderIndex(h, [/^email$/, /^contact.?email$/, /^primary.?email$/, /^billing.?email$/, /e-mail/, /email/]));
      setColCc(detectHeaderIndex(h, [/cc/, /additional.?email/, /secondary.?email/, /extra.?email/]));
      const shipStateIdx = detectHeaderIndex(h, [/shipping.*state/, /ship.?to.*state/, /ship.*state/]);
      const billStateIdx = detectHeaderIndex(h, [/billing.*state/, /address.*state/, /^state$/, /state/, /province/, /region/, /jurisdiction/]);
      setColState(shipStateIdx >= 0 ? shipStateIdx : billStateIdx);
      setColFallbackState(shipStateIdx >= 0 && billStateIdx !== shipStateIdx ? billStateIdx : -1);
      setColTaxStatus(detectHeaderIndex(h, [/tax.?status/, /tax.?exempt/, /^taxable$/]));
      setColContact(detectHeaderIndex(h, [/contact.?name/, /^contact$/, /shipping.?name/, /billing.?contact/, /person/]));
      setColType(detectHeaderIndex(h, [/exemption/, /cert.?type/, /^type$/, /reason/]));
      setColLabels(detectHeaderIndex(h, [/label/, /tag/, /segment/, /group/]));
      setColExpiry(detectHeaderIndex(h, [/expir/, /valid.?until/, /renewal/]));
      setColTaxId(detectHeaderIndex(h, [/tax.?id/, /permit/, /resale.?no/, /fein/, /ein/, /cert.?num/]));
    }
  }

  const taxStatusAnalysis = React.useMemo(() => {
    if (colTaxStatus < 0) return { hasMixed: false, exemptCount: 0, taxableCount: 0 };
    let exemptCount = 0;
    let taxableCount = 0;
    const hdr = (parsed.headers[colTaxStatus] || "").toLowerCase();
    const isTaxableCol = hdr.includes("taxable") && !hdr.includes("exempt");
    for (const cols of parsed.dataRows) {
      const val = (cols[colTaxStatus] || "").trim().toLowerCase();
      if (!val) continue;
      const isExemptRow = isTaxableCol
        ? val === "no" || val === "false" || val === "non"
        : val === "exempt" || val === "reverse" || val === "true" || val === "yes";
      if (isExemptRow) exemptCount++;
      else taxableCount++;
    }
    return { hasMixed: exemptCount > 0 && taxableCount > 0, exemptCount, taxableCount };
  }, [parsed.dataRows, parsed.headers, colTaxStatus]);

  const analysis = React.useMemo(() => {
    const existingCodes = new Set(
      existingCustomers.map((c) => (c.customerCode || "").trim().toUpperCase()).filter(Boolean)
    );
    const existingEmailState = new Set(
      existingCustomers.map((c) => `${c.contactEmail.trim().toLowerCase()}|${c.stateCode.toUpperCase()}`)
    );

    const ready: {
      customerCode?: string;
      companyName: string;
      contactName: string;
      contactEmail: string;
      ccEmails?: string;
      stateCode: string;
      additionalStates?: string[];
      exemptionType: EcmExemptionType;
      labels?: string;
      existingExpiryDate?: string;
      existingTaxId?: string;
      isDuplicate?: boolean;
    }[] = [];
    const invalidRows: { rowNumber: number; company: string; email: string; reason: string; rawCols: string[] }[] = [];
    let skippedTaxable = 0;
    let duplicateCount = 0;

    const hdrTax = colTaxStatus >= 0 ? (parsed.headers[colTaxStatus] || "").toLowerCase() : "";
    const isTaxableCol = hdrTax.includes("taxable") && !hdrTax.includes("exempt");

    parsed.dataRows.forEach((cols, idx) => {
      const customerCode = colCode >= 0 ? (cols[colCode] || "").trim() : "";
      const companyName = colCompany >= 0 ? (cols[colCompany] || "").trim() : "";
      const contactEmail = colEmail >= 0 ? (cols[colEmail] || "").trim().toLowerCase() : "";
      const ccEmails = colCc >= 0 ? (cols[colCc] || "").trim() : "";

      if (taxStatusAnalysis.hasMixed && onlyTaxExempt && colTaxStatus >= 0) {
        const val = (cols[colTaxStatus] || "").trim().toLowerCase();
        const isExemptRow = isTaxableCol
          ? val === "no" || val === "false" || val === "non"
          : val === "exempt" || val === "reverse" || val === "true" || val === "yes";
        if (!isExemptRow) {
          skippedTaxable++;
          return;
        }
      }

      if (!companyName) {
        invalidRows.push({ rowNumber: idx + 2, company: "(blank)", email: contactEmail, reason: "Missing company name", rawCols: cols });
        return;
      }
      if (!contactEmail || !contactEmail.includes("@")) {
        invalidRows.push({ rowNumber: idx + 2, company: companyName, email: contactEmail || "(blank)", reason: "Missing or invalid email", rawCols: cols });
        return;
      }

      const rawPrimaryState = colState >= 0 ? (cols[colState] || "").trim() : "";
      const rawFallback = colFallbackState >= 0 ? (cols[colFallbackState] || "").trim() : "";
      const rawCombined = rawPrimaryState || rawFallback;
      const stateTokens = rawCombined
        .split(/[,;|]+/)
        .map((s) => normalizeUsStateCode(s))
        .filter(Boolean);
      const stateCode = stateTokens[0] || "";
      if (!stateCode) {
        invalidRows.push({
          rowNumber: idx + 2,
          company: companyName,
          email: contactEmail,
          reason: `Unrecognized US state (${rawCombined || "blank"})`,
          rawCols: cols,
        });
        return;
      }
      const additionalStates = stateTokens.slice(1);

      const isDup =
        (customerCode && existingCodes.has(customerCode.toUpperCase())) ||
        existingEmailState.has(`${contactEmail}|${stateCode}`);
      if (isDup) {
        duplicateCount++;
        if (duplicateMode === "skip") return;
      }

      const contactName = colContact >= 0 ? (cols[colContact] || "").trim() : "";
      const rawType = colType >= 0 ? (cols[colType] || "").trim() : "";
      const labels = colLabels >= 0 ? (cols[colLabels] || "").trim() : "";
      const existingExpiryDate = colExpiry >= 0 ? (cols[colExpiry] || "").trim() : "";
      const existingTaxId = colTaxId >= 0 ? (cols[colTaxId] || "").trim() : "";

      ready.push({
        customerCode: customerCode || undefined,
        companyName,
        contactName: contactName || "Accounts Payable",
        contactEmail,
        ccEmails: ccEmails || undefined,
        stateCode,
        additionalStates: additionalStates.length > 0 ? additionalStates : undefined,
        exemptionType: normalizeExemptionType(rawType, defaultType),
        labels: labels || undefined,
        existingExpiryDate: existingExpiryDate || undefined,
        existingTaxId: existingTaxId || undefined,
        isDuplicate: isDup,
      });
    });

    return { ready, invalidRows, skippedTaxable, duplicateCount };
  }, [
    parsed.dataRows,
    parsed.headers,
    existingCustomers,
    colCode,
    colCompany,
    colEmail,
    colCc,
    colState,
    colFallbackState,
    colTaxStatus,
    colContact,
    colType,
    colLabels,
    colExpiry,
    colTaxId,
    defaultType,
    onlyTaxExempt,
    duplicateMode,
    taxStatusAnalysis.hasMixed,
  ]);

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfNotice(null);
    setUploadedFileName(file.name);
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (isPdf) {
      if (file.size > 12 * 1024 * 1024) {
        setPdfNotice("PDF file exceeds the 12 MB limit. Please upload a smaller PDF or a CSV file.");
        return;
      }
      setPdfBusy(true);
      void (async () => {
        try {
          const data = await extractPdfCustomersInCloud(file);
          if (!data.ok || !data.csvText) {
            setPdfNotice(data.error || "Could not extract customer rows from that PDF.");
            return;
          }
          setCsvText(data.csvText);
          setPdfNotice(`Extracted rows from ${file.name}.`);
          setStep(2);
        } catch {
          setPdfNotice("Could not reach the server to read that PDF.");
        } finally {
          setPdfBusy(false);
        }
      })();
      return;
    }
    if (!/\.(csv|txt)$/i.test(file.name) && file.type && !file.type.startsWith("text/")) {
      setPdfNotice("Unsupported file format. Please upload a .csv, .txt, or .pdf file.");
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      setPdfNotice("Could not read that CSV file from disk.");
    };
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.trim()) {
        setCsvText(reader.result);
        setStep(2);
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadErrors = () => {
    if (analysis.invalidRows.length === 0) return;
    // Same writer as every other export: quotes cells correctly and neutralises spreadsheet
    // formulas (a cell starting with =, +, - or @), since this file echoes uploaded content.
    const csv = buildCleanCsv(
      [...parsed.headers, "Import Error"],
      analysis.invalidRows.map((r) => [...r.rawCols, r.reason])
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "saastaxcalc-import-errors.csv";
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 2500);
  };

  const handleImport = () => {
    if (analysis.ready.length === 0) return;
    onImport(analysis.ready, autoSend, duplicateMode);
    onClose();
  };

  const renderColSelect = (label: string, value: number, setter: (n: number) => void, required?: boolean) => (
    <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
      <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#0b2247" }}>
        {label} {required ? <span style={{ color: "#dc2626" }}>*</span> : <span style={{ color: "#64748b", fontWeight: 500 }}>(optional)</span>}
      </label>
      <select
        className="field-select"
        style={{ height: "30px", fontSize: "12px", borderRadius: "6px" }}
        value={value}
        onChange={(e) => setter(Number(e.target.value))}
      >
        <option value={-1}>— Not mapped —</option>
        {parsed.headers.map((hdr, idx) => (
          <option key={idx} value={idx}>
            {hdr || `Column ${idx + 1}`}
          </option>
        ))}
      </select>
    </div>
  );

  const canProceedToStep2 = parsed.headers.length > 0 && parsed.dataRows.length > 0;
  const canProceedToStep3 = colCompany >= 0 && colEmail >= 0 && colState >= 0;

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal-card" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
        <div className="ecm-modal-head">
          <div>
            <h3 className="ecm-modal-head-title">Bulk Import (CSV or PDF)</h3>
            <span className="ecm-modal-head-step">
              Step {step} of 3 · {step === 1 ? "Upload File" : step === 2 ? "Match Columns" : "Review & Import"}
            </span>
          </div>
          <button
            type="button"
            className="ecm-modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Slim 3-step progress bar */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "4px", padding: "8px 16px 0" }}>
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              style={{
                height: "3px",
                borderRadius: "999px",
                background: step >= s ? "#0b2247" : "#e2e8f0",
                transition: "background-color 0.15s ease",
              }}
            />
          ))}
        </div>

        <div className="ecm-modal-scroll" style={{ padding: "14px 16px" }}>
          {step === 1 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <p style={{ margin: 0, fontSize: "12.5px", color: "#475569", lineHeight: 1.45 }}>
                Paste your customer CSV rows below (header row first). Only <strong>Company Name</strong>, <strong>Email</strong>, and <strong>State</strong> are required.
              </p>

              {pdfNotice && (
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: pdfNotice.startsWith("Extracted") ? "#166534" : "#b91c1c",
                    background: pdfNotice.startsWith("Extracted") ? "#f0fdf4" : "#fef2f2",
                    border: `1px solid ${pdfNotice.startsWith("Extracted") ? "#bbf7d0" : "#fecaca"}`,
                    borderRadius: "7px",
                    padding: "7px 10px",
                  }}
                >
                  {pdfNotice}
                </div>
              )}

              {(showPasteBox || true) && (
                <textarea
                  rows={4}
                  value={csvText}
                  placeholder={"Company Name,Email,State\nYour Customer LLC,billing@customer.com,CA"}
                  onChange={(e) => setCsvText(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px",
                    fontFamily: "monospace",
                    fontSize: "11.5px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "7px",
                    background: "#f8fafc",
                  }}
                />
              )}
            </div>
          )}

          {step === 2 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div
                style={{
                  fontSize: "12px",
                  color: "#334155",
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: "7px",
                  padding: "8px 10px",
                }}
              >
                Found <strong>{parsed.dataRows.length}</strong> row{parsed.dataRows.length === 1 ? "" : "s"}
                {uploadedFileName ? ` in ${uploadedFileName}` : ""}. Confirm the 3 required columns below.
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "9px" }}>
                {renderColSelect("Company Name", colCompany, setColCompany, true)}
                {renderColSelect("Primary Email", colEmail, setColEmail, true)}
                {renderColSelect("Primary / Ship State", colState, setColState, true)}
              </div>

              <div>
                <button
                  type="button"
                  style={{
                    background: "transparent",
                    border: "none",
                    padding: "4px 0",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#2c5e3f",
                    cursor: "pointer",
                  }}
                  onClick={() => setShowOptionalCols((v) => !v)}
                >
                  {showOptionalCols ? "▾ Hide optional columns" : "▸ Map optional columns (Customer ID, Tax Status, Contact, Tags…)"}
                </button>

                {showOptionalCols && (
                  <div
                    style={{
                      marginTop: "8px",
                      padding: "10px",
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      background: "#f8fafc",
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: "8px",
                    }}
                  >
                    {renderColSelect("Customer Code / ID", colCode, setColCode)}
                    {renderColSelect("Tax Exempt / Status", colTaxStatus, setColTaxStatus)}
                    {renderColSelect("Exemption Type", colType, setColType)}
                    {renderColSelect("Contact Name", colContact, setColContact)}
                    {renderColSelect("CC Emails", colCc, setColCc)}
                    {renderColSelect("Labels / Tags", colLabels, setColLabels)}
                    {renderColSelect("Existing Expiry Date", colExpiry, setColExpiry)}
                    {renderColSelect("Existing Tax ID", colTaxId, setColTaxId)}
                    <div style={{ display: "flex", flexDirection: "column", gap: "3px", gridColumn: "1 / -1" }}>
                      <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#0b2247" }}>
                        When Exemption Type Is Blank
                      </label>
                      <select
                        className="field-select"
                        style={{ height: "30px", fontSize: "12px", borderRadius: "6px" }}
                        value={defaultType}
                        onChange={(e) => setDefaultType(e.target.value as EcmExemptionType)}
                      >
                        {Object.entries(EXEMPTION_TYPE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  padding: "9px 11px",
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                  <span style={{ color: "#166534", fontWeight: 800 }}>
                    ✓ {analysis.ready.length} Ready to Import
                  </span>
                  {analysis.skippedTaxable > 0 && (
                    <span style={{ color: "#475569" }}>· {analysis.skippedTaxable} Taxable skipped</span>
                  )}
                  {analysis.duplicateCount > 0 && (
                    <span style={{ color: "#92400e" }}>· {analysis.duplicateCount} Duplicate{analysis.duplicateCount === 1 ? "" : "s"}</span>
                  )}
                  {analysis.invalidRows.length > 0 && (
                    <span style={{ color: "#b91c1c", fontWeight: 700 }}>· {analysis.invalidRows.length} Invalid</span>
                  )}
                </div>
                {analysis.invalidRows.length > 0 && (
                  <button
                    type="button"
                    className="ecm-btn-sm"
                    style={{ borderColor: "#b91c1c", color: "#b91c1c" }}
                    onClick={handleDownloadErrors}
                  >
                    <Download size={10} /> Error Rows CSV
                  </button>
                )}
              </div>

              {analysis.ready.length > 0 && (
                <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden" }}>
                  <div style={{ background: "#f8fafc", padding: "6px 10px", fontSize: "11px", fontWeight: 700, color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                    Preview ({Math.min(4, analysis.ready.length)} of {analysis.ready.length})
                  </div>
                  {analysis.ready.slice(0, 4).map((row, i) => (
                    <div
                      key={`${row.contactEmail}-${i}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        padding: "7px 10px",
                        fontSize: "12px",
                        borderTop: i === 0 ? "none" : "1px solid #f1f5f9",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: "block", color: "#0b2247", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {row.companyName}
                        </strong>
                        <span style={{ fontSize: "11px", color: "#64748b" }}>{row.contactEmail}</span>
                      </div>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "#0b2247", background: "#eff6ff", padding: "2px 7px", borderRadius: "5px", flexShrink: 0 }}>
                        {row.stateCode}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", color: "#334155" }}>
                {taxStatusAnalysis.hasMixed && (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "7px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={onlyTaxExempt}
                      onChange={(e) => setOnlyTaxExempt(e.target.checked)}
                    />
                    <span>
                      Only import rows marked <strong>Tax-Exempt</strong> ({taxStatusAnalysis.exemptCount} of {taxStatusAnalysis.exemptCount + taxStatusAnalysis.taxableCount})
                    </span>
                  </label>
                )}
                {analysis.duplicateCount > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, color: "#0b2247" }}>Duplicates:</span>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                      <input type="radio" name="dupMode" checked={duplicateMode === "skip"} onChange={() => setDuplicateMode("skip")} />
                      Skip
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                      <input type="radio" name="dupMode" checked={duplicateMode === "update"} onChange={() => setDuplicateMode("update")} />
                      Update details
                    </label>
                  </div>
                )}
                <label style={{ display: "inline-flex", alignItems: "center", gap: "7px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={autoSend}
                    onChange={(e) => setAutoSend(e.target.checked)}
                  />
                  <span>Send certificate request emails immediately</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="ecm-modal-foot">
          {step === 1 ? (
            <>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!canProceedToStep2}
                onClick={() => setStep(2)}
              >
                Next: Match Columns →
              </button>
            </>
          ) : step === 2 ? (
            <>
              <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
                ← Back
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!canProceedToStep3}
                onClick={() => setStep(3)}
              >
                Next: Review ({analysis.ready.length} Ready) →
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn-secondary" onClick={() => setStep(2)}>
                ← Back
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleImport}
                disabled={analysis.ready.length === 0}
              >
                Import {analysis.ready.length} Customer{analysis.ready.length === 1 ? "" : "s"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface ReviewCertificateModalProps {
  customer: EcmCustomer;
  canReview?: boolean;
  onClose: () => void;
  onApprove: (customerId: string, notes: string, certificateId?: string) => void;
  onRequestFix: (customerId: string, reason: string, certificateId?: string) => void;
  onAddCertificate?: (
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
  onSendRequest?: () => void;
  onOpenPortal?: () => void;
}

export function ReviewCertificateModal({
  customer,
  canReview = true,
  onClose,
  onApprove,
  onRequestFix,
  onAddCertificate,
  onSendRequest,
  onOpenPortal,
}: ReviewCertificateModalProps) {
  const allCerts = React.useMemo(() => getCustomerCertificates(customer), [customer]);
  const [selectedCertId, setSelectedCertId] = useState<string>(allCerts[0]?.id || "");
  const cert = allCerts.find((c) => c.id === selectedCertId) || allCerts[0];
  const stateCoverage = React.useMemo(() => computeCustomerStateCoverage(customer), [customer]);
  const cheatSheet = React.useMemo(
    () => getStateReviewerCheatSheet(cert?.stateCode || customer.stateCode, cert?.formNumber || customer.expectedForm),
    [cert?.stateCode, cert?.formNumber, customer.stateCode, customer.expectedForm]
  );
  // Open by default when reviewing a Pending certificate; collapsed once Approved
  const [cheatSheetOpen, setCheatSheetOpen] = useState<boolean>(
    !cert || cert.reviewStatus === "pending_review"
  );
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCheckedItems({});
    setCheatSheetOpen(!cert || cert.reviewStatus === "pending_review");
  }, [cert?.id, cert?.reviewStatus]);

  const mandatoryDoneCount = cheatSheet.mandatoryChecks.filter((it) => Boolean(checkedItems[it.id])).length;
  const allMandatoryChecked =
    !cert ||
    cert.reviewStatus === "approved" ||
    mandatoryDoneCount >= cheatSheet.mandatoryChecks.length;

  // Inline "+ Add State Certificate" drawer state
  const [showAddCert, setShowAddCert] = useState(false);
  const [newCertState, setNewCertState] = useState(customer.stateCode || "CA");
  const [newCertExtraStates, setNewCertExtraStates] = useState("");
  const [newCertType, setNewCertType] = useState<EcmExemptionType>(
    customer.exemptionType === "buyer_select" ? "resale" : customer.exemptionType
  );
  const [newCertForm, setNewCertForm] = useState("CDTFA-230");
  const [newCertTaxId, setNewCertTaxId] = useState("");
  const [newCertSignedDate, setNewCertSignedDate] = useState(new Date().toISOString().slice(0, 10));
  const [newCertExpiry, setNewCertExpiry] = useState("");
  const [newCertAutoApprove, setNewCertAutoApprove] = useState(false);

  const livePreviewEvals = React.useMemo(() => {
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

  const defaultFix =
    cert?.validationIssues.map((i) => i.message).join(" ") ||
    "Missing authorized signature or valid state Tax ID.";
  const [notes, setNotes] = useState(defaultFix);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [copiedTaxId, setCopiedTaxId] = useState(false);

  useEffect(() => {
    if (!cert?.fileDataUrl || cert.mimeType !== "application/pdf") {
      setPdfBlobUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;

    if (!cert.fileDataUrl.startsWith("data:")) {
      // Fetch signed HTTPS PDF into a same-origin Blob URL so Chrome/Safari render it inline cleanly
      fetch(cert.fileDataUrl)
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          if (cancelled) return;
          if (blob) {
            objectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
            setPdfBlobUrl(objectUrl);
          } else {
            setPdfBlobUrl(cert.fileDataUrl || null);
          }
        })
        .catch(() => {
          if (!cancelled) setPdfBlobUrl(cert.fileDataUrl || null);
        });
      return () => {
        cancelled = true;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };
    }

    try {
      const base64 = cert.fileDataUrl.split(",")[1] || "";
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/pdf" });
      objectUrl = URL.createObjectURL(blob);
      setPdfBlobUrl(objectUrl);
    } catch {
      setPdfBlobUrl(cert.fileDataUrl);
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [cert?.fileDataUrl, cert?.mimeType]);

  if (!cert) {
    return (
      <div className="ecm-modal-backdrop" onClick={onClose}>
        <div className="ecm-modal" style={{ maxWidth: "740px" }} onClick={(e) => e.stopPropagation()}>
          <div className="panel-header" style={{ padding: "8px 12px" }}>
            <h3 className="panel-title">
              Review Account — {customer.companyName} ({customer.stateCode})
            </h3>
            <button
              type="button"
              onClick={onClose}
              style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
              aria-label="Close modal"
            >
              <X size={16} />
            </button>
          </div>

          <div className="panel-body" style={{ padding: "16px" }}>
            <div className="ecm-review-grid" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
              <div className="sub-box" style={{ marginBottom: 0 }}>
                <div className="sub-box-head">Certificate Status</div>
                <div style={{ padding: "24px 16px", textAlign: "center", color: "#334155" }}>
                  <AlertTriangle size={32} color="#B45309" style={{ margin: "0 auto 10px" }} />
                  <div style={{ fontWeight: 700, fontSize: "14px", color: "#07193D" }}>
                    No Certificate Uploaded Yet
                  </div>
                  <p style={{ fontSize: "12.5px", marginTop: "6px", color: "#475569", lineHeight: 1.5 }}>
                    <strong>{customer.companyName}</strong> has not submitted a signed exemption certificate yet.
                    Send them a request email or open their 1-click upload link to collect one.
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px", marginTop: "14px" }}>
                    {onSendRequest && (
                      <button
                        type="button"
                        className="ecm-btn-sm ecm-btn-primary-sm"
                        onClick={() => {
                          onClose();
                          onSendRequest();
                        }}
                      >
                        <Mail size={13} /> Send Request Email
                      </button>
                    )}
                    {onOpenPortal && (
                      <button
                        type="button"
                        className="ecm-btn-sm"
                        onClick={() => {
                          onOpenPortal();
                        }}
                      >
                        <ExternalLink size={13} /> Copy &amp; Open Upload Link
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="sub-box" style={{ marginBottom: 0 }}>
                <div className="sub-box-head">Customer Account Details</div>
                <table className="rate-table">
                  <tbody>
                    {customer.customerCode && (
                      <tr>
                        <td>Customer Code</td>
                        <td className="val" style={{ fontFamily: "monospace" }}>{customer.customerCode}</td>
                      </tr>
                    )}
                    <tr>
                      <td>Company</td>
                      <td className="val">{customer.companyName}</td>
                    </tr>
                    <tr>
                      <td>Contact</td>
                      <td className="val">{customer.contactName || "—"}</td>
                    </tr>
                    <tr>
                      <td>Email</td>
                      <td className="val">{customer.contactEmail}</td>
                    </tr>
                    <tr>
                      <td>State</td>
                      <td className="val">{customer.stateCode}</td>
                    </tr>
                    <tr>
                      <td>Expected Form</td>
                      <td className="val">{customer.expectedForm || "Standard Exemption Certificate"}</td>
                    </tr>
                    {customer.labels && customer.labels.length > 0 && (
                      <tr>
                        <td>Labels</td>
                        <td className="val">{customer.labels.join(", ")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {customer.internalNotes && (
                  <div
                    style={{
                      margin: "10px",
                      padding: "7px 10px",
                      background: "#F4F8FD",
                      border: "1px solid #d8dbd0",
                      borderRadius: "4px",
                      fontSize: "12px",
                      color: "#17231d",
                    }}
                  >
                    <strong>Internal Note:</strong> {customer.internalNotes}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const viewerUrl = pdfBlobUrl || null;

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "960px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">
            Review Certificate — {customer.companyName} ({customer.stateCode})
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="panel-body" style={{ padding: "14px 16px" }}>
          {/* Multi-Certificate Switcher & Per-State Coverage Strip */}
          <div
            style={{
              marginBottom: "12px",
              padding: "10px 12px",
              background: "#F8FAFC",
              border: "1px solid #DBE4F0",
              borderRadius: "8px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
                <strong style={{ fontSize: "11.5px", color: "#0B2247" }}>
                  Certificates on File ({allCerts.length}):
                </strong>
                {allCerts.map((cItem) => {
                  const active = cItem.id === cert.id;
                  return (
                    <button
                      key={cItem.id}
                      type="button"
                      onClick={() => setSelectedCertId(cItem.id)}
                      style={{
                        padding: "3px 9px",
                        borderRadius: "999px",
                        fontSize: "11px",
                        fontWeight: 700,
                        cursor: "pointer",
                        border: active ? "1.5px solid #0B2247" : "1px solid #CBD5E1",
                        background: active ? "#0B2247" : "#FFFFFF",
                        color: active ? "#FFFFFF" : "#1E293B",
                      }}
                    >
                      {cItem.stateCode} · {cItem.formNumber} ({cItem.reviewStatus === "approved" ? "Approved" : cItem.reviewStatus === "rejected" ? "Needs Fix" : "Pending"})
                    </button>
                  );
                })}
              </div>
              {canReview && onAddCertificate && (
                <button
                  type="button"
                  className="ecm-btn-sm"
                  onClick={() => setShowAddCert((v) => !v)}
                  style={{ fontSize: "11px", padding: "4px 9px", fontWeight: 700 }}
                >
                  {showAddCert ? "Close Form" : "+ Add State Certificate"}
                </button>
              )}
            </div>

            {/* Per-State Coverage Breakdown (Never blindly turns unsupported states green) */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "#475569" }}>State Coverage:</span>
              {stateCoverage.map((row) => {
                const bg =
                  row.status === "valid" || row.status === "no_tax_state"
                    ? "#DCFCE7"
                    : row.status === "conditional" || row.status === "expiring_soon"
                    ? "#FEF3C7"
                    : row.status === "pending_review"
                    ? "#e8f0e8"
                    : "#FEE2E2";
                const fg =
                  row.status === "valid" || row.status === "no_tax_state"
                    ? "#166534"
                    : row.status === "conditional" || row.status === "expiring_soon"
                    ? "#92400E"
                    : row.status === "pending_review"
                    ? "#1E40AF"
                    : "#991B1B";
                const tag =
                  row.status === "valid"
                    ? "Valid"
                    : row.status === "no_tax_state"
                    ? "No Tax"
                    : row.status === "conditional"
                    ? "Conditional"
                    : row.status === "pending_review"
                    ? "Pending"
                    : row.status === "expiring_soon"
                    ? "Expiring"
                    : row.status === "not_accepted"
                    ? "Form Not Accepted"
                    : "Missing";
                return (
                  <span
                    key={row.stateCode}
                    title={row.reason}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: bg,
                      color: fg,
                      fontSize: "11px",
                      fontWeight: 700,
                    }}
                  >
                    {row.stateCode}: {tag}
                    {row.status === "not_accepted" && row.recommendedForm ? ` (Need ${row.recommendedForm})` : ""}
                  </span>
                );
              })}
            </div>

            {/* Inline "+ Add State Certificate" Form */}
            {showAddCert && onAddCertificate && (
              <div
                style={{
                  marginTop: "10px",
                  padding: "10px 12px",
                  background: "#FFFFFF",
                  border: "1px solid #CBD5E1",
                  borderRadius: "7px",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#0B2247", marginBottom: "8px" }}>
                  Attach Additional State or Multi-State Certificate to {customer.companyName}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px", marginBottom: "8px" }}>
                  <label style={{ fontSize: "11px", color: "#334155" }}>
                    Primary State
                    <input
                      value={newCertState}
                      onChange={(e) => setNewCertState(e.target.value.toUpperCase().slice(0, 2))}
                      className="field-input"
                      placeholder="CA"
                      style={{ marginTop: "3px", width: "100%" }}
                    />
                  </label>
                  <label style={{ fontSize: "11px", color: "#334155" }}>
                    Form / Multi-State Type
                    <select
                      value={newCertForm}
                      onChange={(e) => setNewCertForm(e.target.value)}
                      className="field-select"
                      style={{ marginTop: "3px", width: "100%" }}
                    >
                      <option value="CDTFA-230">CA CDTFA-230 (Resale)</option>
                      <option value="TX 01-339">TX 01-339 (Resale/Exempt)</option>
                      <option value="NY ST-120">NY ST-120 (Resale)</option>
                      <option value="CO DR 5002">CO DR 5002 (Exemption)</option>
                      <option value="SSTGB Form F0003">SSTGB Form F0003 (24 SST States)</option>
                      <option value="MTC Uniform Resale Certificate">MTC Uniform Resale (Multi-State)</option>
                    </select>
                  </label>
                  <label style={{ fontSize: "11px", color: "#334155" }}>
                    Exemption Type
                    <select
                      value={newCertType}
                      onChange={(e) => setNewCertType(e.target.value as EcmExemptionType)}
                      className="field-select"
                      style={{ marginTop: "3px", width: "100%" }}
                    >
                      <option value="resale">Resale</option>
                      <option value="nonprofit">Nonprofit / 501(c)(3)</option>
                      <option value="government">Government</option>
                      <option value="ca_direct_pay">CA $5M Direct-Pay</option>
                      <option value="co_negotiated_msa">CO Negotiated MSA</option>
                    </select>
                  </label>
                  <label style={{ fontSize: "11px", color: "#334155" }}>
                    Extra Claimed States (optional)
                    <input
                      value={newCertExtraStates}
                      onChange={(e) => setNewCertExtraStates(e.target.value)}
                      className="field-input"
                      placeholder="e.g. TX, NY, WA, OH"
                      style={{ marginTop: "3px", width: "100%" }}
                    />
                  </label>
                  <label style={{ fontSize: "11px", color: "#334155" }}>
                    Tax ID / Permit #
                    <input
                      value={newCertTaxId}
                      onChange={(e) => setNewCertTaxId(e.target.value)}
                      className="field-input"
                      placeholder="State permit #"
                      style={{ marginTop: "3px", width: "100%" }}
                    />
                  </label>
                  <label style={{ fontSize: "11px", color: "#334155" }}>
                    Expiration (blank = blanket)
                    <input
                      type="date"
                      value={newCertExpiry}
                      onChange={(e) => setNewCertExpiry(e.target.value)}
                      className="field-input"
                      style={{ marginTop: "3px", width: "100%" }}
                    />
                  </label>
                </div>

                {/* Live Multi-State Acceptance Preview */}
                {livePreviewEvals.length > 0 && (
                  <div style={{ marginBottom: "8px", fontSize: "11px", color: "#334155" }}>
                    <strong>Live State Acceptance Check:</strong>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "5px", marginTop: "4px" }}>
                      {livePreviewEvals.map((ev) => (
                        <span
                          key={ev.stateCode}
                          title={ev.reason}
                          style={{
                            padding: "2px 7px",
                            borderRadius: "4px",
                            fontWeight: 700,
                            background:
                              ev.status === "accepted" || ev.status === "no_tax_state"
                                ? "#DCFCE7"
                                : ev.status === "conditional"
                                ? "#FEF3C7"
                                : "#FEE2E2",
                            color:
                              ev.status === "accepted" || ev.status === "no_tax_state"
                                ? "#166534"
                                : ev.status === "conditional"
                                ? "#92400E"
                                : "#991B1B",
                          }}
                        >
                          {ev.stateCode}: {ev.status === "accepted" ? "Accepted" : ev.status === "conditional" ? "Conditional" : ev.status === "no_tax_state" ? "No Tax" : "Not Accepted"}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11.5px", color: "#334155" }}>
                    <input
                      type="checkbox"
                      checked={newCertAutoApprove}
                      onChange={(e) => setNewCertAutoApprove(e.target.checked)}
                    />
                    Mark as Approved immediately
                  </label>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: "5px 12px", fontSize: "11.5px" }}
                    onClick={() => {
                      const extras = newCertExtraStates
                        .split(/[,;\s]+/)
                        .map((s) => s.trim().toUpperCase())
                        .filter((s) => /^[A-Z]{2}$/.test(s));
                      const claimed = Array.from(new Set([newCertState.toUpperCase(), ...extras]));
                      onAddCertificate(customer.id, {
                        stateCode: newCertState.toUpperCase(),
                        coveredStates: claimed,
                        exemptionType: newCertType,
                        formNumber: newCertForm,
                        taxId: newCertTaxId,
                        signedDate: newCertSignedDate,
                        expirationDate: newCertExpiry,
                        autoApprove: newCertAutoApprove,
                      });
                      setShowAddCert(false);
                      setNewCertExtraStates("");
                      setNewCertTaxId("");
                    }}
                  >
                    Save Certificate
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="ecm-review-grid" style={{ gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)" }}>
            {/* Left: Document Preview */}
            <div className="sub-box" style={{ marginBottom: 0 }}>
              <div className="sub-box-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <span>Uploaded Document Preview</span>
                {cert.fileDataUrl && (
                  <div style={{ display: "inline-flex", gap: "5px" }}>
                    {pdfBlobUrl && (
                      <a
                        href={pdfBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ecm-btn-sm"
                        style={{ textDecoration: "none", padding: "1px 6px", fontSize: "10.5px" }}
                      >
                        <ExternalLink size={10} /> Full Screen
                      </a>
                    )}
                    <a
                      href={pdfBlobUrl || cert.fileDataUrl}
                      download={cert.fileName}
                      className="ecm-btn-sm"
                      style={{ textDecoration: "none", padding: "1px 6px", fontSize: "10.5px" }}
                    >
                      <Download size={10} /> Download
                    </a>
                  </div>
                )}
              </div>
              <div style={{ padding: "6px", minHeight: "460px", background: "#FFFFFF" }}>
                {cert.fileDataUrl && cert.mimeType.startsWith("image/") ? (
                  <img
                    src={cert.fileDataUrl}
                    alt={cert.fileName}
                    style={{ maxWidth: "100%", maxHeight: "480px", display: "block", margin: "0 auto", borderRadius: "3px", border: "1px solid #CBD5E1" }}
                  />
                ) : viewerUrl ? (
                  <object
                    data={viewerUrl}
                    type="application/pdf"
                    aria-label={cert.fileName}
                    style={{ width: "100%", height: "480px", border: "1px solid #CBD5E1", borderRadius: "3px", background: "#FFFFFF", display: "block" }}
                  >
                    <embed
                      src={viewerUrl}
                      type="application/pdf"
                      style={{ width: "100%", height: "480px", border: "none", display: "block" }}
                    />
                  </object>
                ) : (
                  <div style={{ padding: "20px 12px", textAlign: "center", color: "#334155" }}>
                    <FileText size={32} color="#17231d" style={{ margin: "0 auto 8px" }} />
                    <div style={{ fontWeight: 700, fontSize: "13px", color: "#07193D" }}>{cert.fileName}</div>
                    <div style={{ fontSize: "12px", marginTop: "4px" }}>
                      {Math.round(cert.fileSizeBytes / 1024)} KB &middot; {cert.mimeType}
                    </div>
                    <div style={{ fontSize: "11.5px", marginTop: "8px", color: "#64748B" }}>
                      Upload a real PDF or PNG via the customer&apos;s 1-click upload link to render
                      the live document preview side-by-side here.
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Validation & Approval Controls */}
            <div>
              <div className="sub-box">
                <div className="sub-box-head">
                  Extracted Fields &amp; Validation Score ({cert.validationScore}/100)
                </div>
                <table className="rate-table">
                  <tbody>
                    {customer.customerCode && (
                      <tr>
                        <td>Customer Code</td>
                        <td className="val" style={{ fontFamily: "monospace" }}>{customer.customerCode}</td>
                      </tr>
                    )}
                    <tr>
                      <td>Buyer Entity</td>
                      <td className="val">{cert.buyerLegalName}</td>
                    </tr>
                    {customer.labels && customer.labels.length > 0 && (
                      <tr>
                        <td>Labels</td>
                        <td className="val">{customer.labels.join(", ")}</td>
                      </tr>
                    )}
                    <tr>
                      <td>Form / Document</td>
                      <td className="val">{cert.formNumber}</td>
                    </tr>
                    <tr>
                      <td>State</td>
                      <td className="val">{cert.stateCode}</td>
                    </tr>
                    <tr>
                      <td>State Tax ID</td>
                      <td className="val">
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                          <span style={{ fontFamily: "monospace", fontWeight: 700 }}>{cert.taxId || "MISSING"}</span>
                          {cert.taxId && (
                            <button
                              type="button"
                              className="ecm-btn-sm"
                              style={{ padding: "1px 5px", fontSize: "10px" }}
                              onClick={() => {
                                void navigator.clipboard.writeText(cert.taxId);
                                setCopiedTaxId(true);
                                setTimeout(() => setCopiedTaxId(false), 1800);
                              }}
                              title="Copy Tax ID to paste into state verification portal"
                            >
                              {copiedTaxId ? <Check size={10} /> : <Copy size={10} />}
                              {copiedTaxId ? "Copied" : "Copy"}
                            </button>
                          )}
                          {(() => {
                            const verifyInfo = getStateVerifyInfo(cert.stateCode);
                            if (!verifyInfo || !cert.taxId) return null;
                            return (
                              <a
                                href={verifyInfo.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ecm-btn-sm ecm-btn-primary-sm"
                                style={{ padding: "1px 6px", fontSize: "10px", textDecoration: "none" }}
                                title={`Open official ${cert.stateCode} Department of Revenue lookup portal`}
                              >
                                <ShieldCheck size={10} /> {verifyInfo.label} <ExternalLink size={9} />
                              </a>
                            );
                          })()}
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td>Signature</td>
                      <td className="val">
                        {(() => {
                          const rule = getStateComplianceRule(cert.stateCode, customer.exemptionType);
                          if (!rule.requiresSignature) return "Not required (state-issued)";
                          return cert.hasSignature ? "Present ✓" : "Missing ✗";
                        })()}
                      </td>
                    </tr>
                    <tr>
                      <td>Signed Date</td>
                      <td className="val">{cert.signedDate || "Not provided"}</td>
                    </tr>
                    <tr>
                      <td>Expiration Date</td>
                      <td className="val">
                        {(() => {
                          const v = formatCertificateValidity(cert.expirationDate, cert.stateCode, customer.exemptionType);
                          return (
                            <>
                              <strong>{v.primary}</strong>{" "}
                              <span style={{ fontSize: "11px", color: "#516480", fontWeight: 500 }}>
                                ({v.note})
                              </span>
                            </>
                          );
                        })()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {customer.internalNotes && (
                <div
                  style={{
                    padding: "7px 10px",
                    background: "#F4F8FD",
                    border: "1px solid #d8dbd0",
                    borderRadius: "4px",
                    fontSize: "12px",
                    color: "#17231d",
                    marginBottom: "10px",
                  }}
                >
                  <strong>Internal Note:</strong> {customer.internalNotes}
                </div>
              )}

              {cert.validationIssues.length === 0 ? (
                <div
                  style={{
                    padding: "8px 10px",
                    background: "#D0F2D8",
                    border: "1px solid #12582B",
                    borderRadius: "4px",
                    fontSize: "12px",
                    color: "#12582B",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    marginBottom: "10px",
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>All required certificate checks passed.</span>
                </div>
              ) : (
                <div
                  style={{
                    padding: "8px 10px",
                    background: "#FEF1C0",
                    border: "1px solid #D97706",
                    borderRadius: "4px",
                    fontSize: "12px",
                    color: "#85380B",
                    marginBottom: "10px",
                  }}
                >
                  <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: "5px", marginBottom: "4px" }}>
                    <AlertTriangle size={14} /> Flagged Audit Issues ({cert.validationIssues.length})
                  </div>
                  {cert.validationIssues.map((iss, idx) => (
                    <div key={idx} style={{ marginTop: "3px" }}>
                      • <strong>{iss.severity.toUpperCase()}:</strong> {iss.message}
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginBottom: "10px" }}>
                <label htmlFor="rev-notes" className="form-label" style={{ display: "block", marginBottom: "4px" }}>
                  Reviewer Notes / Revision Reason
                </label>
                <textarea
                  id="rev-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe what needs to be corrected (shown to the customer if you request a revision)…"
                  style={{
                    width: "100%",
                    padding: "6px 8px",
                    fontSize: "12px",
                    border: "1px solid #7B91AE",
                    borderRadius: "4px",
                  }}
                />
              </div>

              {/* Feature 2: State Audit Cheat Sheet & Mandatory Reviewer Checklist */}
              <div
                style={{
                  marginTop: "10px",
                  marginBottom: "12px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "7px",
                  background: "#F8FAFC",
                  overflow: "hidden",
                }}
              >
                <button
                  type="button"
                  onClick={() => setCheatSheetOpen((v) => !v)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    padding: "8px 11px",
                    background: "#EEF4FC",
                    border: "none",
                    borderBottom: cheatSheetOpen ? "1px solid #D4E2F4" : "none",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div>
                    <strong style={{ display: "block", fontSize: "12px", color: "#0B2247" }}>
                      {cheatSheet.heading}
                    </strong>
                    <span style={{ fontSize: "10.5px", color: "#475569" }}>
                      {cheatSheet.formTitle} · Verified {cheatSheet.lastVerified}
                    </span>
                  </div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                    <span
                      style={{
                        padding: "2px 7px",
                        borderRadius: "999px",
                        fontSize: "10.5px",
                        fontWeight: 700,
                        background: allMandatoryChecked ? "#DCFCE7" : "#FEF3C7",
                        color: allMandatoryChecked ? "#166534" : "#92400E",
                      }}
                    >
                      {cert.reviewStatus === "approved"
                        ? "Verified"
                        : `${mandatoryDoneCount}/${cheatSheet.mandatoryChecks.length} Required`}
                    </span>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "#0B2247" }}>
                      {cheatSheetOpen ? "Hide ▲" : "Show ▼"}
                    </span>
                  </div>
                </button>

                {cheatSheetOpen && (
                  <div style={{ padding: "10px 12px", fontSize: "11.5px", color: "#1E293B" }}>
                    <div style={{ fontWeight: 700, fontSize: "11px", color: "#0B2247", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                      Mandatory Checks (Official State Instructions)
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "10px" }}>
                      {cheatSheet.mandatoryChecks.map((item) => (
                        <label
                          key={item.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "7px",
                            cursor: "pointer",
                            lineHeight: 1.4,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checkedItems[item.id]) || cert.reviewStatus === "approved"}
                            disabled={cert.reviewStatus === "approved"}
                            onChange={(e) =>
                              setCheckedItems((prev) => ({ ...prev, [item.id]: e.target.checked }))
                            }
                            style={{ marginTop: "2px", flexShrink: 0 }}
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>

                    {cheatSheet.recommendedChecks.length > 0 && (
                      <>
                        <div style={{ fontWeight: 700, fontSize: "10.5px", color: "#475569", marginBottom: "5px", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                          Recommended Internal Checks (Optional)
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "5px", marginBottom: "10px", color: "#475569" }}>
                          {cheatSheet.recommendedChecks.map((item) => (
                            <label
                              key={item.id}
                              style={{
                                display: "flex",
                                alignItems: "flex-start",
                                gap: "7px",
                                cursor: "pointer",
                                lineHeight: 1.4,
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(checkedItems[item.id])}
                                onChange={(e) =>
                                  setCheckedItems((prev) => ({ ...prev, [item.id]: e.target.checked }))
                                }
                                style={{ marginTop: "2px", flexShrink: 0 }}
                              />
                              <span>{item.label}</span>
                            </label>
                          ))}
                        </div>
                      </>
                    )}

                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", paddingTop: "6px", borderTop: "1px solid #E2E8F0", marginBottom: "6px" }}>
                      <a
                        href={cheatSheet.officialReferenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ecm-btn-sm"
                        style={{ textDecoration: "none", fontSize: "11px", padding: "3px 8px" }}
                      >
                        <ExternalLink size={11} /> {cheatSheet.officialReferenceLabel}
                      </a>
                      {cheatSheet.verifyPortalUrl && cheatSheet.verifyPortalLabel && cheatSheet.verifyPortalUrl !== cheatSheet.officialReferenceUrl && (
                        <a
                          href={cheatSheet.verifyPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ecm-btn-sm"
                          style={{ textDecoration: "none", fontSize: "11px", padding: "3px 8px" }}
                        >
                          <ExternalLink size={11} /> {cheatSheet.verifyPortalLabel}
                        </a>
                      )}
                    </div>

                    <div style={{ fontSize: "10px", color: "#64748B", lineHeight: 1.35 }}>
                      {cheatSheet.disclaimer}
                    </div>
                  </div>
                )}
              </div>

              {canReview ? (
                <div>
                  {!allMandatoryChecked && (
                    <div style={{ fontSize: "11px", color: "#92400E", marginBottom: "6px", fontWeight: 600 }}>
                      Tick all {cheatSheet.mandatoryChecks.length} mandatory state checklist items above to unlock Approve.
                    </div>
                  )}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    <button
                      type="button"
                      className="ecm-btn-sm ecm-btn-primary-sm"
                      disabled={!allMandatoryChecked}
                      title={!allMandatoryChecked ? "Complete all mandatory state checks above before approving" : "Approve certificate"}
                      style={!allMandatoryChecked ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
                      onClick={() => {
                        const auditSuffix = `[Checklist verified: ${mandatoryDoneCount}/${cheatSheet.mandatoryChecks.length} mandatory ${cert.stateCode} checks]`;
                        const finalNotes = notes.trim() ? `${notes.trim()} ${auditSuffix}` : auditSuffix;
                        onApprove(customer.id, finalNotes, cert.id);
                        onClose();
                      }}
                    >
                      <CheckCircle2 size={14} /> Approve Certificate
                    </button>
                    <button
                      type="button"
                      className="ecm-btn-sm"
                      style={{ borderColor: "#A81414", color: "#A81414" }}
                      onClick={() => {
                        onRequestFix(customer.id, notes, cert.id);
                        onClose();
                      }}
                    >
                      <Mail size={14} /> Request Revision
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: "6px 9px",
                    background: "#E8EFF8",
                    border: "1px solid #9FB5D1",
                    borderRadius: "3px",
                    fontSize: "11.5px",
                    color: "#142033",
                  }}
                >
                  <strong>Read-only review:</strong> Only <strong>Owner</strong> or <strong>Tax Reviewer</strong> seats can approve or reject certificates.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmailPreviewModal({
  log,
  onClose,
  canManage = false,
  onCancelScheduled,
  onRescheduleScheduled,
}: {
  log: EcmEmailLog;
  onClose: () => void;
  canManage?: boolean;
  onCancelScheduled?: (log: EcmEmailLog) => Promise<void>;
  onRescheduleScheduled?: (log: EcmEmailLog, newIso: string) => Promise<void>;
}) {
  const defaultTz = "America/New_York";
  const initDate = log.scheduledAt ? new Date(log.scheduledAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const initParts = getTimeZoneDateParts(
    Number.isNaN(initDate.getTime()) ? new Date(Date.now() + 24 * 60 * 60 * 1000) : initDate,
    defaultTz
  );
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const initHour12 = String(initParts.hour % 12 === 0 ? 12 : initParts.hour % 12);
  const initMeridiem: "AM" | "PM" = initParts.hour >= 12 ? "PM" : "AM";
  const snappedMin = SCHEDULE_MINUTES.reduce((best, m) =>
    Math.abs(Number(m) - initParts.minute) < Math.abs(Number(best) - initParts.minute) ? m : best
  );

  const [showReschedule, setShowReschedule] = useState(false);
  const [timeZone, setTimeZone] = useState(defaultTz);
  const [scheduleDate, setScheduleDate] = useState(`${initParts.year}-${pad2(initParts.month)}-${pad2(initParts.day)}`);
  const [scheduleHour, setScheduleHour] = useState(initHour12);
  const [scheduleMinute, setScheduleMinute] = useState(snappedMin);
  const [scheduleMeridiem, setScheduleMeridiem] = useState<"AM" | "PM">(initMeridiem);
  const [busyAction, setBusyAction] = useState<"cancel" | "reschedule" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isScheduled = log.deliveryStatus === "scheduled";
  const scheduledUtcDate = useMemo(
    () => zonedDateTimeToUtcDate(scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone),
    [scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone]
  );

  const handleCancel = async () => {
    if (!onCancelScheduled || busyAction) return;
    setActionError(null);
    setBusyAction("cancel");
    try {
      await onCancelScheduled(log);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel scheduled email.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReschedule = async () => {
    if (!onRescheduleScheduled || busyAction || !scheduledUtcDate) return;
    if (scheduledUtcDate.getTime() <= Date.now() + 60 * 1000) {
      setActionError("Please choose a date and time at least 2 minutes in the future.");
      return;
    }
    setActionError(null);
    setBusyAction("reschedule");
    try {
      await onRescheduleScheduled(log, scheduledUtcDate.toISOString());
      setShowReschedule(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not reschedule email.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "580px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">Email Details</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="panel-body" style={{ padding: "14px 16px" }}>
          <table className="rate-table" style={{ marginBottom: "10px", border: "1px solid #C2CEDE" }}>
            <tbody>
              <tr>
                <td><strong>To</strong></td>
                <td>{log.recipientCompany} &lt;{log.recipientEmail}&gt;</td>
              </tr>
              {log.ccEmails && log.ccEmails.length > 0 && (
                <tr>
                  <td><strong>CC</strong></td>
                  <td>{log.ccEmails.join(", ")}</td>
                </tr>
              )}
              <tr>
                <td><strong>Subject</strong></td>
                <td>{log.subject}</td>
              </tr>
              <tr>
                <td><strong>Type / Status</strong></td>
                <td>{log.emailType} &nbsp;|&nbsp; <strong>{log.deliveryStatus.toUpperCase()}</strong></td>
              </tr>
              {log.deliveryError && (
                <tr>
                  <td><strong>Error</strong></td>
                  <td style={{ color: "#A81414", fontWeight: 700 }}>{log.deliveryError}</td>
                </tr>
              )}
              <tr>
                <td><strong>{isScheduled && log.scheduledAt ? "Scheduled For" : "Timestamp"}</strong></td>
                <td>{new Date((isScheduled && log.scheduledAt) ? log.scheduledAt : log.sentAt).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
          <pre
            style={{
              whiteSpace: "pre-wrap",
              fontFamily: "var(--font-serif)",
              fontSize: "12.5px",
              lineHeight: 1.5,
              background: "#F4F8FD",
              border: "1px solid #C2CEDE",
              borderRadius: "4px",
              padding: "10px 12px",
              margin: 0,
            }}
          >
            {log.bodyText}
          </pre>

          {isScheduled && canManage && (onCancelScheduled || onRescheduleScheduled) && (
            <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px solid #d7e1dd" }}>
              {actionError && (
                <div style={{ marginBottom: "8px", fontSize: "12px", color: "#b91c1c", fontWeight: 600 }}>
                  {actionError}
                </div>
              )}
              {showReschedule && onRescheduleScheduled && (
                <div
                  style={{
                    padding: "10px 12px",
                    marginBottom: "10px",
                    background: "#f8fafc",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    display: "grid",
                    gap: "8px",
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      style={{ padding: "4px 8px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                    />
                    <select
                      value={scheduleHour}
                      onChange={(e) => setScheduleHour(e.target.value)}
                      style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                    >
                      {SCHEDULE_HOURS.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                    <select
                      value={scheduleMinute}
                      onChange={(e) => setScheduleMinute(e.target.value)}
                      style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                    >
                      {SCHEDULE_MINUTES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <select
                      value={scheduleMeridiem}
                      onChange={(e) => setScheduleMeridiem(e.target.value as "AM" | "PM")}
                      style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                    >
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                    <select
                      value={timeZone}
                      onChange={(e) => setTimeZone(e.target.value)}
                      style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                    >
                      {US_SCHEDULE_TIMEZONES.map((tz) => (
                        <option key={tz.id} value={tz.id}>{tz.label}</option>
                      ))}
                    </select>
                  </div>
                  {scheduledUtcDate && (
                    <div style={{ fontSize: "11px", color: "#475569" }}>
                      New send time: <strong>{formatScheduledSummary(scheduledUtcDate, timeZone)}</strong>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleReschedule()}
                      style={{ padding: "5px 12px", fontSize: "12px" }}
                    >
                      {busyAction === "reschedule" ? "Saving..." : "Save New Time"}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={Boolean(busyAction)}
                      onClick={() => setShowReschedule(false)}
                      style={{ padding: "5px 12px", fontSize: "12px" }}
                    >
                      Keep Original
                    </button>
                  </div>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: "8px" }}>
                  {onRescheduleScheduled && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={Boolean(busyAction)}
                      onClick={() => setShowReschedule((v) => !v)}
                      style={{ padding: "6px 12px", fontSize: "12px" }}
                    >
                      Reschedule
                    </button>
                  )}
                  {onCancelScheduled && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleCancel()}
                      style={{ padding: "6px 12px", fontSize: "12px", color: "#b91c1c", borderColor: "#fca5a5" }}
                    >
                      {busyAction === "cancel" ? "Canceling..." : "Cancel Scheduled Email"}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={onClose}
                  style={{ padding: "6px 14px", fontSize: "12px" }}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface EditCustomerModalProps {
  customer: EcmCustomer;
  onClose: () => void;
  onSave: (
    customerId: string,
    updates: {
      customerCode?: string;
      companyName: string;
      contactName: string;
      contactEmail: string;
      ccEmails?: string;
      stateCode: string;
      additionalStates?: string;
      exemptionType: EcmExemptionType;
      expectedForm: string;
      labels?: string;
      internalNotes?: string;
    }
  ) => void | Promise<void>;
}

export function EditCustomerModal({ customer, onClose, onSave }: EditCustomerModalProps) {
  const [tab, setTab] = useState<1 | 2 | 3>(1);
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const [customerCode, setCustomerCode] = useState(customer.customerCode || "");
  const [companyName, setCompanyName] = useState(customer.companyName);
  const [contactName, setContactName] = useState(customer.contactName);
  const [contactEmail, setContactEmail] = useState(customer.contactEmail);
  const [ccEmails, setCcEmails] = useState((customer.ccEmails || []).join(", "));
  const [stateCode, setStateCode] = useState(customer.stateCode);
  const [additionalStates, setAdditionalStates] = useState((customer.additionalStates || []).join(", "));
  const [exemptionType, setExemptionType] = useState<EcmExemptionType>(customer.exemptionType);
  const [expectedForm, setExpectedForm] = useState(customer.expectedForm);
  const [labels, setLabels] = useState((customer.labels || []).join(", "));
  const [internalNotes, setInternalNotes] = useState(customer.internalNotes || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setTab(1);
      setErrorMsg("Please enter the company legal name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setTab(2);
      setErrorMsg("Please enter a valid primary contact email.");
      return;
    }
    if (ccEmails.trim()) {
      const invalidCc = ccEmails
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .find((addr) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr));
      if (invalidCc) {
        setTab(2);
        setErrorMsg(`Invalid CC email address: ${invalidCc}`);
        return;
      }
    }
    void handleSave();
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Await the parent so the modal stays open if the save fails, instead of
      // closing over a change that was never persisted.
      await onSave(customer.id, {
        customerCode: customerCode.trim() || undefined,
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim().toLowerCase(),
        ccEmails: ccEmails.trim() || undefined,
        stateCode,
        additionalStates: additionalStates.trim() || undefined,
        exemptionType,
        expectedForm: expectedForm.trim(),
        labels: labels.trim() || undefined,
        internalNotes: internalNotes.trim() || undefined,
      });
      onClose();
    } catch {
      setErrorMsg("Could not save your changes. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header matching homepage panel header */}
        <div className="ecm-modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h3 className="ecm-modal-head-title">Edit Customer</h3>
            <span className="ecm-modal-head-step">{customer.companyName}</span>
          </div>
          <button
            type="button"
            className="ecm-modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Step / Tab Navigation Bar */}
        <div className="ecm-step-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 1}
            className={`ecm-step-btn ${tab === 1 ? "active" : ""}`}
            onClick={() => {
              setErrorMsg("");
              setTab(1);
            }}
          >
            <span className="ecm-step-badge">1</span>
            <span>Company</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 2}
            className={`ecm-step-btn ${tab === 2 ? "active" : ""}`}
            onClick={() => {
              setErrorMsg("");
              setTab(2);
            }}
          >
            <span className="ecm-step-badge">2</span>
            <span>Contact</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 3}
            className={`ecm-step-btn ${tab === 3 ? "active" : ""}`}
            onClick={() => {
              setErrorMsg("");
              setTab(3);
            }}
          >
            <span className="ecm-step-badge">3</span>
            <span>Exemption &amp; Notes</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div className="ecm-modal-scroll">
            {errorMsg && (
              <div className="ecm-field-error" role="alert">
                • {errorMsg}
              </div>
            )}

            {/* TAB 1: Company Identification */}
            {tab === 1 && (
              <div className="ecm-step-pane">
                <div className="ecm-field">
                  <label htmlFor="edit-co" className="ecm-field-label">
                    <span>Company Legal Name <span className="ecm-field-req">*</span></span>
                    <span className="ecm-field-badge">Required</span>
                  </label>
                  <input
                    id="edit-co"
                    required
                    autoFocus={allowDesktopAutoFocus()}
                    className="ecm-control-input"
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                  />
                </div>

                <div className="ecm-field">
                  <label htmlFor="edit-code" className="ecm-field-label">
                    <span>Customer Code / ERP ID</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="edit-code"
                    className="ecm-control-input"
                    placeholder="e.g. CUS-1042 or NS-884"
                    value={customerCode}
                    onChange={(e) => setCustomerCode(e.target.value)}
                  />
                </div>

                <div className="ecm-field">
                  <label htmlFor="edit-state" className="ecm-field-label">
                    <span>Primary Tax State <span className="ecm-field-req">*</span></span>
                  </label>
                  <select
                    id="edit-state"
                    className="ecm-control-select"
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                  >
                    {US_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.code} — {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* TAB 2: Contact & Notification Recipients */}
            {tab === 2 && (
              <div className="ecm-step-pane">
                <div className="ecm-field">
                  <label htmlFor="edit-contact" className="ecm-field-label">
                    <span>Primary Contact Name</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="edit-contact"
                    autoFocus={allowDesktopAutoFocus()}
                    className="ecm-control-input"
                    placeholder="e.g. Accounts Payable"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </div>

                <div className="ecm-field">
                  <label htmlFor="edit-email" className="ecm-field-label">
                    <span>Primary Email <span className="ecm-field-req">*</span></span>
                    <span className="ecm-field-badge">Required</span>
                  </label>
                  <input
                    id="edit-email"
                    type="email"
                    required
                    className="ecm-control-input"
                    value={contactEmail}
                    onChange={(e) => {
                      setContactEmail(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                  />
                </div>

                <div className="ecm-field">
                  <label htmlFor="edit-cc" className="ecm-field-label">
                    <span>CC Notification Emails</span>
                    <span className="ecm-field-badge">Optional</span>
                  </label>
                  <input
                    id="edit-cc"
                    type="text"
                    className="ecm-control-input"
                    placeholder="tax@customer.com, controller@customer.com"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                  />
                  <span className="ecm-field-hint">
                    Comma-separated. CC contacts receive copies of upload requests &amp; reminder notices.
                  </span>
                </div>
              </div>
            )}

            {/* TAB 3: Exemption Rules & Internal Notes */}
            {tab === 3 && (
              <div className="ecm-step-pane">
                <div className="ecm-field">
                  <label htmlFor="edit-type" className="ecm-field-label">
                    <span>Exemption Type <span className="ecm-field-req">*</span></span>
                  </label>
                  <select
                    id="edit-type"
                    className="ecm-control-select"
                    value={exemptionType}
                    onChange={(e) => {
                      const next = e.target.value as EcmExemptionType;
                      setExemptionType(next);
                      setExpectedForm(EXEMPTION_TYPE_LABELS[next].defaultForm);
                    }}
                  >
                    {Object.entries(EXEMPTION_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label} ({v.defaultForm})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                  <div className="ecm-field">
                    <label htmlFor="edit-form" className="ecm-field-label">
                      <span>Expected Form</span>
                    </label>
                    <input
                      id="edit-form"
                      className="ecm-control-input"
                      value={expectedForm}
                      onChange={(e) => setExpectedForm(e.target.value)}
                    />
                  </div>
                  <div className="ecm-field">
                    <label htmlFor="edit-extra-states" className="ecm-field-label">
                      <span>Additional States</span>
                    </label>
                    <input
                      id="edit-extra-states"
                      type="text"
                      className="ecm-control-input"
                      placeholder="e.g. TX, NY"
                      value={additionalStates}
                      onChange={(e) => setAdditionalStates(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                  <div className="ecm-field">
                    <label htmlFor="edit-labels" className="ecm-field-label">
                      <span>Labels / Tags</span>
                    </label>
                    <input
                      id="edit-labels"
                      className="ecm-control-input"
                      placeholder="e.g. VIP, DROP SHIP"
                      value={labels}
                      onChange={(e) => setLabels(e.target.value)}
                    />
                  </div>
                  <div className="ecm-field">
                    <label htmlFor="edit-notes" className="ecm-field-label">
                      <span>Internal Notes</span>
                      <span className="ecm-field-badge">Staff Only</span>
                    </label>
                    <input
                      id="edit-notes"
                      className="ecm-control-input"
                      placeholder="Staff-only note"
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Bar with Homepage Buttons */}
          <div className="ecm-modal-foot">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <div className="ecm-foot-actions">
              {tab < 3 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setTab((prev) => ((prev + 1) as 1 | 2 | 3))}
                >
                  Next Tab →
                </button>
              )}
              <button type="submit" className="btn-primary" disabled={saving}>
                <CheckCircle2 size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BulkEditCustomersModalProps {
  selectedCount: number;
  onClose: () => void;
  onApply: (updates: {
    stateCode?: string;
    appendAdditionalStates?: string;
    exemptionType?: EcmExemptionType;
    expectedForm?: string;
    appendCcEmails?: string;
    appendLabels?: string;
    sendUpdatedEmail: boolean;
  }) => void;
}

export function BulkEditCustomersModal({
  selectedCount,
  onClose,
  onApply,
}: BulkEditCustomersModalProps) {
  const [stateCode, setStateCode] = useState("");
  const [appendAdditionalStates, setAppendAdditionalStates] = useState("");
  const [exemptionType, setExemptionType] = useState<"" | EcmExemptionType>("");
  const [expectedForm, setExpectedForm] = useState("");
  const [appendCcEmails, setAppendCcEmails] = useState("");
  const [appendLabels, setAppendLabels] = useState("");
  const [sendUpdatedEmail, setSendUpdatedEmail] = useState(false);

  const hasAnyChange = Boolean(
    stateCode ||
    appendAdditionalStates.trim() ||
    exemptionType ||
    expectedForm.trim() ||
    appendCcEmails.trim() ||
    appendLabels.trim()
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyChange) return;
    onApply({
      stateCode: stateCode || undefined,
      appendAdditionalStates: appendAdditionalStates.trim() || undefined,
      exemptionType: exemptionType || undefined,
      expectedForm: expectedForm.trim() || undefined,
      appendCcEmails: appendCcEmails.trim() || undefined,
      appendLabels: appendLabels.trim() || undefined,
      sendUpdatedEmail,
    });
    onClose();
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">Bulk Edit ({selectedCount} Customers)</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <form className="panel-body" onSubmit={handleSubmit} style={{ padding: "14px 16px" }}>
          <p style={{ margin: "0 0 10px", fontSize: "12.5px", color: "#334155" }}>
            Only fields you change below will be updated across all{" "}
            <strong>{selectedCount} selected</strong> customers. Leave any field on{" "}
            <strong>Keep unchanged</strong> to preserve each customer&apos;s current value.
          </p>

          <div className="form-row">
            <label htmlFor="bulk-state" className="form-label">Primary State</label>
            <select
              id="bulk-state"
              className="field-select"
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
            >
              <option value="">— Keep unchanged —</option>
              {US_STATES.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.code} — {st.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <label htmlFor="bulk-extra-states" className="form-label">Add Extra States</label>
            <input
              id="bulk-extra-states"
              className="field-input"
              placeholder="e.g. TX, NY (appends to selected)"
              value={appendAdditionalStates}
              onChange={(e) => setAppendAdditionalStates(e.target.value)}
            />
          </div>

          <div className="form-row">
            <label htmlFor="bulk-type" className="form-label">Exemption Type</label>
            <select
              id="bulk-type"
              className="field-select"
              value={exemptionType}
              onChange={(e) => setExemptionType(e.target.value as "" | EcmExemptionType)}
            >
              <option value="">— Keep unchanged —</option>
              {Object.entries(EXEMPTION_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label} ({v.defaultForm})
                </option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <label htmlFor="bulk-form" className="form-label">Expected Form</label>
            <input
              id="bulk-form"
              className="field-input"
              placeholder="Leave blank to keep or auto-fill from type"
              value={expectedForm}
              onChange={(e) => setExpectedForm(e.target.value)}
            />
          </div>

          <div className="form-row">
            <label htmlFor="bulk-cc" className="form-label">Add CC Email(s)</label>
            <input
              id="bulk-cc"
              className="field-input"
              placeholder="e.g. tax@yourcompany.com (appends to selected)"
              value={appendCcEmails}
              onChange={(e) => setAppendCcEmails(e.target.value)}
            />
          </div>

          <div className="form-row">
            <label htmlFor="bulk-labels" className="form-label">Add Label(s)</label>
            <input
              id="bulk-labels"
              className="field-input"
              placeholder="e.g. DROP SHIP, VIP (appends to selected)"
              value={appendLabels}
              onChange={(e) => setAppendLabels(e.target.value)}
            />
          </div>

          <div style={{ margin: "8px 0 12px" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12.5px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={sendUpdatedEmail}
                onChange={(e) => setSendUpdatedEmail(e.target.checked)}
              />
              <span>Email certificate request updates to all {selectedCount} customers</span>
            </label>
          </div>

          <div className="btn-row">
            <button
              type="submit"
              className="btn-primary"
              disabled={!hasAnyChange}
            >
              Apply to {selectedCount} Customers
            </button>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SendEmailModalProps {
  customer: EcmCustomer;
  senderCompany?: string;
  onClose: () => void;
  onSend: (recipients: {
    to: string;
    cc: string[];
    deliveryMode: "separate" | "cc_thread";
    senderFormat?: "via_platform" | "direct";
  }) => void;
}

export function SendEmailModal({
  customer,
  onClose,
  onSend,
}: SendEmailModalProps) {
  const ccList = customer.ccEmails || [];
  const allEmails = [customer.contactEmail, ...ccList];
  const [selected, setSelected] = useState<string[]>(allEmails);
  const toggleEmail = (addr: string) => {
    setSelected((prev) =>
      prev.includes(addr) ? prev.filter((x) => x !== addr) : [...prev, addr]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length === 0) return;
    const hasPrimary = selected.includes(customer.contactEmail);
    const to = hasPrimary ? customer.contactEmail : selected[0];
    const cc = selected.filter((x) => x !== to);
    // Mode B: Always send separate direct emails, with direct business sender format
    onSend({ to, cc, deliveryMode: "separate", senderFormat: "direct" });
    onClose();
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "470px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">Send Email — {customer.companyName}</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <form className="panel-body" onSubmit={handleSubmit} style={{ padding: "12px 14px" }}>
          <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#334155" }}>
            Choose who should receive this exemption certificate email:
          </p>

          <div className="ecm-toolbar-group" style={{ marginBottom: "8px" }}>
            <button
              type="button"
              className={`ecm-btn-sm ${selected.length === allEmails.length ? "ecm-btn-primary-sm" : ""}`}
              onClick={() => setSelected(allEmails)}
            >
              Both (Primary + CC)
            </button>
            <button
              type="button"
              className={`ecm-btn-sm ${selected.length === 1 && selected[0] === customer.contactEmail ? "ecm-btn-primary-sm" : ""}`}
              onClick={() => setSelected([customer.contactEmail])}
            >
              Primary Only
            </button>
            {ccList.length > 0 && (
              <button
                type="button"
                className={`ecm-btn-sm ${!selected.includes(customer.contactEmail) && selected.length === ccList.length ? "ecm-btn-primary-sm" : ""}`}
                onClick={() => setSelected(ccList)}
              >
                CC Only
              </button>
            )}
          </div>

          <div
            className="sub-box"
            style={{ marginBottom: "8px", padding: "6px 8px", display: "flex", flexDirection: "column", gap: "5px" }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12.5px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={selected.includes(customer.contactEmail)}
                onChange={() => toggleEmail(customer.contactEmail)}
              />
              <span><strong>{customer.contactEmail}</strong></span>
              <span className="badge badge-neutral" style={{ marginLeft: "auto" }}>Primary</span>
            </label>
            {ccList.map((cc) => (
              <label key={cc} style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12.5px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={selected.includes(cc)}
                  onChange={() => toggleEmail(cc)}
                />
                <span>{cc}</span>
                <span className="badge badge-neutral" style={{ marginLeft: "auto" }}>CC</span>
              </label>
            ))}
          </div>

          <div className="btn-row" style={{ marginTop: "12px" }}>
            <button type="submit" className="btn-primary" disabled={selected.length === 0}>
              Send to {selected.length} Recipient{selected.length === 1 ? "" : "s"}
            </button>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface RemindCampaignModalProps {
  candidates: {
    customer: EcmCustomer;
    reason: string;
    daysSinceLastReminder: number | null;
  }[];
  onClose: () => void;
  onConfirmSend: (customerIds: string[], scheduledAtIso?: string) => void;
}

export const US_SCHEDULE_TIMEZONES = [
  { id: "America/New_York", label: "Eastern Time (ET)" },
  { id: "America/Chicago", label: "Central Time (CT)" },
  { id: "America/Denver", label: "Mountain Time (MT)" },
  { id: "America/Phoenix", label: "Arizona (MST)" },
  { id: "America/Los_Angeles", label: "Pacific Time (PT)" },
  { id: "America/Anchorage", label: "Alaska Time (AKT)" },
  { id: "Pacific/Honolulu", label: "Hawaii Time (HST)" },
  { id: "Asia/Kolkata", label: "India Standard Time (IST)" },
  { id: "UTC", label: "UTC" },
] as const;

export const SCHEDULE_HOURS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
export const SCHEDULE_MINUTES = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

export function getTimeZoneDateParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || "0");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") === 24 ? 0 : get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

function getDefaultUsDateStr(timeZone: string): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const p = getTimeZoneDateParts(tomorrow, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function zonedDateTimeToUtcDate(
  dateStr: string,
  hour12: string,
  minuteStr: string,
  meridiem: "AM" | "PM",
  timeZone: string
): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const h12 = Number(hour12);
  const minute = Number(minuteStr);
  if (!year || !month || !day || Number.isNaN(h12) || Number.isNaN(minute)) return null;

  const hour24 = meridiem === "AM" ? (h12 === 12 ? 0 : h12) : h12 === 12 ? 12 : h12 + 12;
  const targetUtcWall = Date.UTC(year, month - 1, day, hour24, minute, 0, 0);

  // Two-pass offset refinement handles DST transitions cleanly
  let guess = targetUtcWall;
  for (let i = 0; i < 2; i++) {
    const p = getTimeZoneDateParts(new Date(guess), timeZone);
    const actualWall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    guess += targetUtcWall - actualWall;
  }
  return new Date(guess);
}

export function formatCurrentTimeInZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZoneName: "short",
    }).format(date);
  } catch {
    return "";
  }
}

export function formatScheduledSummary(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZoneName: "short",
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

export function RemindCampaignModal({
  candidates,
  onClose,
  onConfirmSend,
}: RemindCampaignModalProps) {
  // Best-practice 7-day cooldown: pre-select only customers not reminded in the last 7 days
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    candidates
      .filter((c) => c.daysSinceLastReminder === null || c.daysSinceLastReminder >= 7)
      .map((c) => c.customer.id)
  );
  const [deliveryMode, setDeliveryMode] = useState<"now" | "schedule">("now");
  const [timeZone, setTimeZone] = useState<string>("America/New_York");
  const [scheduleDate, setScheduleDate] = useState<string>(() => getDefaultUsDateStr("America/New_York"));
  const [scheduleHour, setScheduleHour] = useState<string>("9");
  const [scheduleMinute, setScheduleMinute] = useState<string>("00");
  const [scheduleMeridiem, setScheduleMeridiem] = useState<"AM" | "PM">("AM");
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  useEffect(() => {
    if (deliveryMode !== "schedule") return;
    setNowTick(new Date());
    const id = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => window.clearInterval(id);
  }, [deliveryMode]);

  const scheduledUtcDate = useMemo(
    () => zonedDateTimeToUtcDate(scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone),
    [scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone]
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAll = () => setSelectedIds(candidates.map((c) => c.customer.id));
  const deselectAll = () => setSelectedIds([]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleError(null);
    if (selectedIds.length === 0) return;
    if (deliveryMode === "schedule") {
      if (!scheduledUtcDate || Number.isNaN(scheduledUtcDate.getTime()) || scheduledUtcDate.getTime() <= Date.now() + 60 * 1000) {
        setScheduleError("Choose a future date and time (at least 2 minutes from now).");
        return;
      }
      onConfirmSend(selectedIds, scheduledUtcDate.toISOString());
      onClose();
      return;
    }
    onConfirmSend(selectedIds);
    onClose();
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "580px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">Send Reminders</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <form className="panel-body" onSubmit={handleSubmit} style={{ padding: "12px 14px" }}>
          {candidates.length === 0 ? (
            <div style={{ padding: "12px 6px", fontSize: "13px", color: "#12582B", fontWeight: 600 }}>
              All accounts are up to date.
            </div>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "6px",
                  marginBottom: "8px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#334155" }}>
                  {selectedIds.length} of {candidates.length} selected
                </span>
                <div style={{ display: "inline-flex", gap: "6px" }}>
                  <button
                    type="button"
                    onClick={selectAll}
                    style={{
                      padding: "3px 8px",
                      fontSize: "11px",
                      fontWeight: 700,
                      border: "1px solid #9ab0ce",
                      borderRadius: "3px",
                      background: "#f4f8fd",
                      color: "#17231d",
                      cursor: "pointer",
                    }}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={deselectAll}
                    style={{
                      padding: "3px 8px",
                      fontSize: "11px",
                      fontWeight: 700,
                      border: "1px solid #cbd5e1",
                      borderRadius: "3px",
                      background: "#ffffff",
                      color: "#475569",
                      cursor: "pointer",
                    }}
                  >
                    Deselect All
                  </button>
                </div>
              </div>

              <div
                className="sub-box"
                style={{ maxHeight: "220px", overflowY: "auto", marginBottom: "10px" }}
              >
                <table className="rate-table">
                  <tbody>
                    {candidates.map(({ customer, reason, daysSinceLastReminder }) => {
                      const checked = selectedIds.includes(customer.id);
                      const inCooldown =
                        daysSinceLastReminder !== null && daysSinceLastReminder < 7;
                      return (
                        <tr
                          key={customer.id}
                          onClick={() => toggle(customer.id)}
                          style={{ cursor: "pointer" }}
                        >
                          <td style={{ width: "26px" }} onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(customer.id)}
                              style={{ cursor: "pointer" }}
                            />
                          </td>
                          <td>
                            <strong>{customer.companyName}</strong>{" "}
                            <span style={{ fontSize: "11px", color: "#475569" }}>
                              ({customer.contactEmail})
                            </span>
                            <div style={{ fontSize: "11px", color: "#334155" }}>
                              {customer.stateCode} &middot; {reason}
                              {inCooldown && (
                                <span className="badge badge-amber" style={{ marginLeft: "6px", fontSize: "9.5px" }}>
                                  Reminded {daysSinceLastReminder === 0 ? "today" : `${daysSinceLastReminder}d ago`}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Delivery Timing: Send Now vs Schedule Date, 12h AM/PM & US Time Zone */}
              <div
                style={{
                  padding: "10px 11px",
                  border: "1px solid #d8dbd0",
                  borderRadius: "4px",
                  background: "#f6f9fe",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12.5px", color: "#0f172a" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontWeight: 600 }}>
                    <input
                      type="radio"
                      name="remindDeliveryMode"
                      checked={deliveryMode === "now"}
                      onChange={() => {
                        setDeliveryMode("now");
                        setScheduleError(null);
                      }}
                    />
                    Send Now
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontWeight: 600 }}>
                    <input
                      type="radio"
                      name="remindDeliveryMode"
                      checked={deliveryMode === "schedule"}
                      onChange={() => setDeliveryMode("schedule")}
                    />
                    Schedule Date &amp; Time
                  </label>
                </div>

                {deliveryMode === "schedule" && (
                  <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
                    {/* Time Zone selector + Live US clock */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>
                          Time Zone
                        </label>
                        <span style={{ fontSize: "11px", fontWeight: 600, color: "#1e40af" }}>
                          Now: {formatCurrentTimeInZone(nowTick, timeZone)}
                        </span>
                      </div>
                      <select
                        value={timeZone}
                        onChange={(e) => {
                          setTimeZone(e.target.value);
                          setScheduleError(null);
                        }}
                        style={{
                          width: "100%",
                          height: "32px",
                          padding: "0 8px",
                          border: "1px solid #7b91ae",
                          borderRadius: "3px",
                          fontSize: "12.5px",
                          background: "#ffffff",
                          color: "#0b1f44",
                        }}
                      >
                        {US_SCHEDULE_TIMEZONES.map((tz) => (
                          <option key={tz.id} value={tz.id}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Date + Hour + Minute + Explicit AM/PM */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(130px, 1.4fr) auto auto auto",
                        gap: "6px",
                        alignItems: "end",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Date</label>
                        <input
                          type="date"
                          value={scheduleDate}
                          onChange={(e) => {
                            setScheduleDate(e.target.value);
                            setScheduleError(null);
                          }}
                          required
                          style={{
                            width: "100%",
                            height: "32px",
                            padding: "0 8px",
                            border: "1px solid #7b91ae",
                            borderRadius: "3px",
                            fontSize: "12.5px",
                            background: "#ffffff",
                            color: "#0b1f44",
                          }}
                        />
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Hour</label>
                        <select
                          value={scheduleHour}
                          onChange={(e) => {
                            setScheduleHour(e.target.value);
                            setScheduleError(null);
                          }}
                          style={{
                            height: "32px",
                            padding: "0 7px",
                            border: "1px solid #7b91ae",
                            borderRadius: "3px",
                            fontSize: "12.5px",
                            background: "#ffffff",
                            color: "#0b1f44",
                          }}
                        >
                          {SCHEDULE_HOURS.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Min</label>
                        <select
                          value={scheduleMinute}
                          onChange={(e) => {
                            setScheduleMinute(e.target.value);
                            setScheduleError(null);
                          }}
                          style={{
                            height: "32px",
                            padding: "0 7px",
                            border: "1px solid #7b91ae",
                            borderRadius: "3px",
                            fontSize: "12.5px",
                            background: "#ffffff",
                            color: "#0b1f44",
                          }}
                        >
                          {SCHEDULE_MINUTES.map((m) => (
                            <option key={m} value={m}>
                              :{m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>AM / PM</label>
                        <div
                          style={{
                            display: "inline-flex",
                            height: "32px",
                            border: "1px solid #7b91ae",
                            borderRadius: "3px",
                            overflow: "hidden",
                            background: "#ffffff",
                          }}
                        >
                          {(["AM", "PM"] as const).map((period) => {
                            const active = scheduleMeridiem === period;
                            return (
                              <button
                                key={period}
                                type="button"
                                onClick={() => {
                                  setScheduleMeridiem(period);
                                  setScheduleError(null);
                                }}
                                style={{
                                  padding: "0 10px",
                                  border: "none",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  background: active ? "#17231d" : "#ffffff",
                                  color: active ? "#ffffff" : "#334155",
                                }}
                              >
                                {period}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {scheduledUtcDate && !scheduleError && (
                      <div
                        style={{
                          fontSize: "11.5px",
                          fontWeight: 600,
                          color: "#17231d",
                          background: "#eaf1fc",
                          border: "1px solid #d8dbd0",
                          borderRadius: "3px",
                          padding: "5px 8px",
                        }}
                      >
                        Sends: {formatScheduledSummary(scheduledUtcDate, timeZone)}
                      </div>
                    )}
                    {scheduleError && (
                      <span style={{ fontSize: "11.5px", color: "#b91c1c", fontWeight: 700 }}>
                        {scheduleError}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="btn-row" style={{ marginTop: "10px" }}>
            {candidates.length > 0 && (
              <button
                type="submit"
                className="btn-primary"
                disabled={selectedIds.length === 0}
              >
                {deliveryMode === "schedule"
                  ? `Schedule ${selectedIds.length} Reminder${selectedIds.length === 1 ? "" : "s"}`
                  : `Send Now (${selectedIds.length})`}
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AutoRemindersModalProps {
  ws: EcmWorkspaceState;
  canEdit: boolean;
  onClose: () => void;
  onSave: (settings: {
    enabled: boolean;
    reminderDays: number[];
    hour: string;
    minute: string;
    meridiem: "AM" | "PM";
    timeZone: string;
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

export function AutoRemindersModal({
  ws,
  canEdit,
  onClose,
  onSave,
  onToast,
}: AutoRemindersModalProps) {
  const [enabled, setEnabled] = useState<boolean>(ws.branding?.autoRemindersEnabled !== false);
  const [days, setDays] = useState<number[]>(
    ws.reminderDays && ws.reminderDays.length > 0 ? ws.reminderDays : [60, 30, 7]
  );
  const [timeZone, setTimeZone] = useState<string>(ws.branding?.autoReminderTimeZone || "America/New_York");
  const [hour, setHour] = useState<string>(ws.branding?.autoReminderHour || "9");
  const [minute, setMinute] = useState<string>(ws.branding?.autoReminderMinute || "00");
  const [meridiem, setMeridiem] = useState<"AM" | "PM">(ws.branding?.autoReminderMeridiem === "PM" ? "PM" : "AM");
  const [saving, setSaving] = useState(false);
  const [runningCheck, setRunningCheck] = useState(false);

  const toggleDay = (d: number) => {
    setDays((prev) => {
      const next = prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d];
      return next.sort((a, b) => b - a);
    });
  };

  const handleToggleEnabled = async (nextVal: boolean) => {
    setEnabled(nextVal);
    if (!canEdit) return;
    setSaving(true);
    try {
      await onSave({
        enabled: nextVal,
        reminderDays: days.length > 0 ? days : [60, 30, 7],
        hour,
        minute,
        meridiem,
        timeZone,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    if (enabled && days.length === 0) {
      onToast("Select at least one reminder interval (e.g. 60, 30, or 7 days).");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        enabled,
        reminderDays: days.length > 0 ? days : [60, 30, 7],
        hour,
        minute,
        meridiem,
        timeZone,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRunAutoCheckNow = async () => {
    if (runningCheck) return;
    setRunningCheck(true);
    try {
      const res = await fetch("/api/ecm/cron-renewals/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ org_email: ws.org.parentEmail || ws.org.email }),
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
        onToast(`Auto-check complete: ${data.sent} reminder${data.sent === 1 ? "" : "s"} sent.`);
      } else if (data.skippedCooldown > 0) {
        onToast(`Auto-check complete: 0 sent (${data.skippedCooldown} already reminded within 7 days).`);
      } else {
        onToast("Auto-check complete: no accounts due right now.");
      }
    } catch {
      onToast("Network error while running auto-check.");
    } finally {
      setRunningCheck(false);
    }
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">Automatic Renewal Reminders</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <form className="panel-body" onSubmit={handleSubmit} style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "#17231d" }}>Automatic Sending</span>
            <div
              style={{
                display: "inline-flex",
                border: "1px solid #9ab0ce",
                borderRadius: "4px",
                overflow: "hidden",
                background: "#ffffff",
              }}
            >
              {([
                { val: true, label: "On" },
                { val: false, label: "Off" },
              ] as const).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  disabled={!canEdit || saving}
                  onClick={() => void handleToggleEnabled(opt.val)}
                  style={{
                    padding: "5px 14px",
                    border: "none",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: canEdit ? "pointer" : "default",
                    background: enabled === opt.val ? "#17231d" : "#ffffff",
                    color: enabled === opt.val ? "#ffffff" : "#334155",
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", fontWeight: 700, color: "#17231d", marginBottom: "6px" }}>
              Days Before Certificate Expiry
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {[90, 60, 30, 14, 7, 1].map((d) => {
                const active = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!canEdit || !enabled}
                    onClick={() => toggleDay(d)}
                    style={{
                      height: "30px",
                      padding: "0 11px",
                      borderRadius: "4px",
                      border: active ? "1px solid #17231d" : "1px solid #d8dbd0",
                      background: active ? "#17231d" : "#fcfcf9",
                      color: active ? "#ffffff" : "#1e293b",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: canEdit && enabled ? "pointer" : "default",
                      opacity: enabled ? 1 : 0.5,
                    }}
                  >
                    {d} {d === 1 ? "day" : "days"}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Time Zone</label>
            <select
              value={timeZone}
              onChange={(e) => setTimeZone(e.target.value)}
              disabled={!canEdit || !enabled}
              style={{
                width: "100%",
                height: "32px",
                padding: "0 8px",
                border: "1px solid #7b91ae",
                borderRadius: "3px",
                fontSize: "12.5px",
                background: "#ffffff",
                color: "#0b1f44",
              }}
            >
              {US_SCHEDULE_TIMEZONES.map((tz) => (
                <option key={tz.id} value={tz.id}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "6px", alignItems: "end" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Hour</label>
              <select
                value={hour}
                onChange={(e) => setHour(e.target.value)}
                disabled={!canEdit || !enabled}
                style={{
                  height: "32px",
                  padding: "0 8px",
                  border: "1px solid #7b91ae",
                  borderRadius: "3px",
                  fontSize: "12.5px",
                  background: "#ffffff",
                  color: "#0b1f44",
                }}
              >
                {SCHEDULE_HOURS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Minute</label>
              <select
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
                disabled={!canEdit || !enabled}
                style={{
                  height: "32px",
                  padding: "0 8px",
                  border: "1px solid #7b91ae",
                  borderRadius: "3px",
                  fontSize: "12.5px",
                  background: "#ffffff",
                  color: "#0b1f44",
                }}
              >
                {SCHEDULE_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    :{m}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>AM / PM</label>
              <div
                style={{
                  display: "inline-flex",
                  height: "32px",
                  border: "1px solid #7b91ae",
                  borderRadius: "3px",
                  overflow: "hidden",
                  background: "#ffffff",
                }}
              >
                {(["AM", "PM"] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    disabled={!canEdit || !enabled}
                    onClick={() => setMeridiem(period)}
                    style={{
                      padding: "0 11px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: canEdit && enabled ? "pointer" : "default",
                      background: meridiem === period ? "#17231d" : "#ffffff",
                      color: meridiem === period ? "#ffffff" : "#334155",
                    }}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "8px",
              paddingTop: "6px",
              borderTop: "1px solid #dce6f4",
            }}
          >
            <button
              type="button"
              className="btn-secondary"
              disabled={runningCheck || !canEdit}
              onClick={handleRunAutoCheckNow}
            >
              {runningCheck ? "Checking…" : "Run Auto-Check Now"}
            </button>
            <div style={{ display: "inline-flex", gap: "6px" }}>
              <button type="submit" className="btn-primary" disabled={!canEdit || saving}>
                {saving ? "Saving…" : "Save Schedule"}
              </button>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface UnifiedRemindersModalProps {
  ws: EcmWorkspaceState;
  candidates: RemindCampaignModalProps["candidates"];
  canEdit: boolean;
  canSendEmails: boolean;
  initialTab?: "send" | "auto";
  onClose: () => void;
  onConfirmSend: (customerIds: string[], scheduledAtIso?: string) => void;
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

export function UnifiedRemindersModal({
  ws,
  candidates,
  canEdit,
  canSendEmails,
  initialTab = "send",
  onClose,
  onConfirmSend,
  onSaveAuto,
  onToast,
}: UnifiedRemindersModalProps) {
  const [tab, setTab] = useState<"send" | "auto">(initialTab);

  // Tab 1: Send / Schedule state
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    candidates.map((c) => c.customer.id)
  );
  const [deliveryMode, setDeliveryMode] = useState<"now" | "schedule">("now");
  const [timeZone, setTimeZone] = useState<string>(ws.branding?.autoReminderTimeZone || "America/New_York");
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    const p = getTimeZoneDateParts(new Date(), ws.branding?.autoReminderTimeZone || "America/New_York");
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  });
  const [scheduleHour, setScheduleHour] = useState<string>("9");
  const [scheduleMinute, setScheduleMinute] = useState<string>("00");
  const [scheduleMeridiem, setScheduleMeridiem] = useState<"AM" | "PM">("AM");
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // Tab 2: Automatic Rules state
  const [autoEnabled, setAutoEnabled] = useState<boolean>(ws.branding?.autoRemindersEnabled !== false);
  const [autoDays, setAutoDays] = useState<number[]>(
    ws.reminderDays && ws.reminderDays.length > 0 ? ws.reminderDays : [60, 30, 7]
  );
  const [autoTimeZone, setAutoTimeZone] = useState<string>(ws.branding?.autoReminderTimeZone || "America/New_York");
  const [autoHour, setAutoHour] = useState<string>(ws.branding?.autoReminderHour || "9");
  const [autoMinute, setAutoMinute] = useState<string>(ws.branding?.autoReminderMinute || "00");
  const [autoMeridiem, setAutoMeridiem] = useState<"AM" | "PM">(ws.branding?.autoReminderMeridiem === "PM" ? "PM" : "AM");
  const [savingAuto, setSavingAuto] = useState(false);
  const [runningCheck, setRunningCheck] = useState(false);

  useEffect(() => {
    if (tab !== "send" || deliveryMode !== "schedule") return;
    const initId = window.setTimeout(() => setNowTick(new Date()), 0);
    const id = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [tab, deliveryMode]);

  const scheduledUtcDate = useMemo(
    () => zonedDateTimeToUtcDate(scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone),
    [scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone]
  );

  const toggleCustomer = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleError(null);
    if (!canSendEmails || selectedIds.length === 0) return;
    if (deliveryMode === "schedule") {
      if (!scheduledUtcDate || Number.isNaN(scheduledUtcDate.getTime()) || scheduledUtcDate.getTime() <= Date.now() + 60 * 1000) {
        setScheduleError("Pick a future date and time (at least 2 minutes from now).");
        return;
      }
      onConfirmSend(selectedIds, scheduledUtcDate.toISOString());
      onClose();
      return;
    }
    onConfirmSend(selectedIds);
    onClose();
  };

  const toggleAutoDay = (d: number) => {
    setAutoDays((prev) => {
      const next = prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d];
      return next.sort((a, b) => b - a);
    });
  };

  const handleToggleAutoEnabled = async (nextVal: boolean) => {
    setAutoEnabled(nextVal);
    if (!canEdit) return;
    setSavingAuto(true);
    try {
      await onSaveAuto({
        enabled: nextVal,
        reminderDays: autoDays.length > 0 ? autoDays : [60, 30, 7],
        hour: autoHour,
        minute: autoMinute,
        meridiem: autoMeridiem,
        timeZone: autoTimeZone,
      });
    } finally {
      setSavingAuto(false);
    }
  };

  const handleSaveAutoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingAuto) return;
    if (autoEnabled && autoDays.length === 0) {
      onToast("Select at least one reminder interval (e.g. 60, 30, or 7 days).");
      return;
    }
    setSavingAuto(true);
    try {
      await onSaveAuto({
        enabled: autoEnabled,
        reminderDays: autoDays.length > 0 ? autoDays : [60, 30, 7],
        hour: autoHour,
        minute: autoMinute,
        meridiem: autoMeridiem,
        timeZone: autoTimeZone,
      });
      // If Automatic Reminders are On, queue eligible accounts for the chosen future time (never immediate)
      if (autoEnabled) {
        const res = await fetch("/api/ecm/cron-renewals/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            org_id: getActiveOrg()?.id,
            schedule_for_today: true,
            schedule_override: {
              hour: autoHour,
              minute: autoMinute,
              meridiem: autoMeridiem,
              timeZone: autoTimeZone,
            },
          }),
        }).catch(() => null);
        const data = res && res.ok ? await res.json().catch(() => null) : null;
        if (data?.sent > 0) {
          const firstSched = Array.isArray(data.actions) ? data.actions.find((a: { scheduledAt?: string }) => a.scheduledAt)?.scheduledAt : undefined;
          const whenLabel = firstSched
            ? formatScheduledSummary(new Date(firstSched), autoTimeZone)
            : `${autoHour}:${autoMinute} ${autoMeridiem}`;
          onToast(`Saved & scheduled ${data.sent} automatic reminder${data.sent === 1 ? "" : "s"} for ${whenLabel}.`);
        } else if (data?.skippedCooldown > 0) {
          onToast(`Schedule saved. ${data.skippedCooldown} account(s) were already reminded within 7 days — use the Send / Schedule tab to send again now.`);
        }
      }
      onClose();
    } finally {
      setSavingAuto(false);
    }
  };

  const handleRunAutoNow = async () => {
    if (runningCheck) return;
    setRunningCheck(true);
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
        onToast(`0 sent — ${data.skippedCooldown} account(s) were already reminded within the last 7 days.`);
      } else {
        onToast("No accounts are due for automatic reminders right now.");
      }
    } catch {
      onToast("Network error while running check.");
    } finally {
      setRunningCheck(false);
    }
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "590px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "8px 12px" }}>
          <h3 className="panel-title">Reminders &amp; Schedule</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Clean 2-tab switcher */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            borderBottom: "1px solid #d8dbd0",
            background: "#f1f6fc",
          }}
        >
          <button
            type="button"
            onClick={() => setTab("send")}
            style={{
              height: "36px",
              border: "none",
              borderBottom: tab === "send" ? "2.5px solid #17231d" : "2.5px solid transparent",
              background: tab === "send" ? "#ffffff" : "transparent",
              color: tab === "send" ? "#17231d" : "#475569",
              fontSize: "12.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Send / Schedule ({candidates.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("auto")}
            style={{
              height: "36px",
              border: "none",
              borderBottom: tab === "auto" ? "2.5px solid #17231d" : "2.5px solid transparent",
              background: tab === "auto" ? "#ffffff" : "transparent",
              color: tab === "auto" ? "#17231d" : "#475569",
              fontSize: "12.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Automatic Rules ({autoEnabled ? "On" : "Off"})
          </button>
        </div>

        {tab === "send" ? (
          <form className="panel-body" onSubmit={handleSendSubmit} style={{ padding: "12px 14px" }}>
            {candidates.length === 0 ? (
              <div style={{ padding: "14px 6px", fontSize: "13px", color: "#12582B", fontWeight: 600 }}>
                All accounts are up to date — nobody needs a reminder right now.
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "6px",
                    marginBottom: "8px",
                  }}
                >
                  <span style={{ fontSize: "12px", color: "#334155" }}>
                    {selectedIds.length} of {candidates.length} selected
                  </span>
                  <div style={{ display: "inline-flex", gap: "6px" }}>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(candidates.map((c) => c.customer.id))}
                      style={{
                        padding: "3px 8px",
                        fontSize: "11px",
                        fontWeight: 700,
                        border: "1px solid #9ab0ce",
                        borderRadius: "3px",
                        background: "#f4f8fd",
                        color: "#17231d",
                        cursor: "pointer",
                      }}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      style={{
                        padding: "3px 8px",
                        fontSize: "11px",
                        fontWeight: 700,
                        border: "1px solid #cbd5e1",
                        borderRadius: "3px",
                        background: "#ffffff",
                        color: "#475569",
                        cursor: "pointer",
                      }}
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                <div className="sub-box" style={{ maxHeight: "200px", overflowY: "auto", marginBottom: "10px" }}>
                  <table className="rate-table">
                    <tbody>
                      {candidates.map(({ customer, reason, daysSinceLastReminder }) => {
                        const checked = selectedIds.includes(customer.id);
                        return (
                          <tr key={customer.id} onClick={() => toggleCustomer(customer.id)} style={{ cursor: "pointer" }}>
                            <td style={{ width: "26px" }} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCustomer(customer.id)}
                                style={{ cursor: "pointer" }}
                              />
                            </td>
                            <td>
                              <strong>{customer.companyName}</strong>{" "}
                              <span style={{ fontSize: "11px", color: "#475569" }}>({customer.contactEmail})</span>
                              <div style={{ fontSize: "11px", color: "#334155" }}>
                                {customer.stateCode} &middot; {reason}
                                {daysSinceLastReminder !== null && (
                                  <span style={{ marginLeft: "6px", color: "#64748b" }}>
                                    (Last sent: {daysSinceLastReminder === 0 ? "today" : `${daysSinceLastReminder}d ago`})
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div
                  style={{
                    padding: "10px 11px",
                    border: "1px solid #d8dbd0",
                    borderRadius: "4px",
                    background: "#f6f9fe",
                    marginBottom: "8px",
                  }}
                >
                  <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12.5px", color: "#0f172a" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontWeight: 600 }}>
                      <input
                        type="radio"
                        name="unifiedDeliveryMode"
                        checked={deliveryMode === "now"}
                        onChange={() => {
                          setDeliveryMode("now");
                          setScheduleError(null);
                        }}
                      />
                      Send Now
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontWeight: 600 }}>
                      <input
                        type="radio"
                        name="unifiedDeliveryMode"
                        checked={deliveryMode === "schedule"}
                        onChange={() => setDeliveryMode("schedule")}
                      />
                      Schedule Exact Date &amp; Time
                    </label>
                  </div>

                  {deliveryMode === "schedule" && (
                    <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                          <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Time Zone</label>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#1e40af" }}>
                            Now: {formatCurrentTimeInZone(nowTick, timeZone)}
                          </span>
                        </div>
                        <select
                          value={timeZone}
                          onChange={(e) => {
                            setTimeZone(e.target.value);
                            setScheduleError(null);
                          }}
                          style={{
                            width: "100%",
                            height: "32px",
                            padding: "0 8px",
                            border: "1px solid #7b91ae",
                            borderRadius: "3px",
                            fontSize: "12.5px",
                            background: "#ffffff",
                            color: "#0b1f44",
                          }}
                        >
                          {US_SCHEDULE_TIMEZONES.map((tz) => (
                            <option key={tz.id} value={tz.id}>
                              {tz.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(130px, 1.4fr) auto auto auto",
                          gap: "6px",
                          alignItems: "end",
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Date</label>
                          <input
                            type="date"
                            value={scheduleDate}
                            onChange={(e) => {
                              setScheduleDate(e.target.value);
                              setScheduleError(null);
                            }}
                            required
                            style={{
                              width: "100%",
                              height: "32px",
                              padding: "0 8px",
                              border: "1px solid #7b91ae",
                              borderRadius: "3px",
                              fontSize: "12.5px",
                              background: "#ffffff",
                              color: "#0b1f44",
                            }}
                          />
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Hour</label>
                          <select
                            value={scheduleHour}
                            onChange={(e) => {
                              setScheduleHour(e.target.value);
                              setScheduleError(null);
                            }}
                            style={{
                              height: "32px",
                              padding: "0 7px",
                              border: "1px solid #7b91ae",
                              borderRadius: "3px",
                              fontSize: "12.5px",
                              background: "#ffffff",
                              color: "#0b1f44",
                            }}
                          >
                            {SCHEDULE_HOURS.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>Min</label>
                          <select
                            value={scheduleMinute}
                            onChange={(e) => {
                              setScheduleMinute(e.target.value);
                              setScheduleError(null);
                            }}
                            style={{
                              height: "32px",
                              padding: "0 7px",
                              border: "1px solid #7b91ae",
                              borderRadius: "3px",
                              fontSize: "12.5px",
                              background: "#ffffff",
                              color: "#0b1f44",
                            }}
                          >
                            {SCHEDULE_MINUTES.map((m) => (
                              <option key={m} value={m}>
                                :{m}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          <label style={{ fontSize: "11px", fontWeight: 700, color: "#17231d" }}>AM / PM</label>
                          <div
                            style={{
                              display: "inline-flex",
                              height: "32px",
                              border: "1px solid #7b91ae",
                              borderRadius: "3px",
                              overflow: "hidden",
                              background: "#ffffff",
                            }}
                          >
                            {(["AM", "PM"] as const).map((period) => (
                              <button
                                key={period}
                                type="button"
                                onClick={() => {
                                  setScheduleMeridiem(period);
                                  setScheduleError(null);
                                }}
                                style={{
                                  padding: "0 10px",
                                  border: "none",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  background: scheduleMeridiem === period ? "#17231d" : "#ffffff",
                                  color: scheduleMeridiem === period ? "#ffffff" : "#334155",
                                }}
                              >
                                {period}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {scheduledUtcDate && !scheduleError && (
                        <div
                          style={{
                            fontSize: "11.5px",
                            fontWeight: 600,
                            color: "#17231d",
                            background: "#eaf1fc",
                            border: "1px solid #d8dbd0",
                            borderRadius: "3px",
                            padding: "5px 8px",
                          }}
                        >
                          Sends: {formatScheduledSummary(scheduledUtcDate, timeZone)}
                        </div>
                      )}
                      {scheduleError && (
                        <span style={{ fontSize: "11.5px", color: "#b91c1c", fontWeight: 700 }}>
                          {scheduleError}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="btn-row" style={{ marginTop: "10px" }}>
              {candidates.length > 0 && canSendEmails && (
                <button type="submit" className="btn-primary" disabled={selectedIds.length === 0}>
                  {deliveryMode === "schedule"
                    ? `Schedule ${selectedIds.length} Reminder${selectedIds.length === 1 ? "" : "s"}`
                    : `Send Now (${selectedIds.length})`}
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </form>
        ) : (
          <form
            className="panel-body"
            onSubmit={handleSaveAutoSubmit}
            style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#17231d" }}>Automatic Sending</span>
              <div
                style={{
                  display: "inline-flex",
                  border: "1px solid #9ab0ce",
                  borderRadius: "4px",
                  overflow: "hidden",
                  background: "#ffffff",
                }}
              >
                {([
                  { val: true, label: "On" },
                  { val: false, label: "Off" },
                ] as const).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={!canEdit || savingAuto}
                    onClick={() => void handleToggleAutoEnabled(opt.val)}
                    style={{
                      padding: "5px 14px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: canEdit ? "pointer" : "default",
                      background: autoEnabled === opt.val ? "#17231d" : "#ffffff",
                      color: autoEnabled === opt.val ? "#ffffff" : "#334155",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "11.5px", fontWeight: 700, color: "#17231d", marginBottom: "6px" }}>
                Days Before Certificate Expiry
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {[90, 60, 30, 14, 7, 1].map((d) => {
                  const active = autoDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!canEdit || !autoEnabled}
                      onClick={() => toggleAutoDay(d)}
                      style={{
                        height: "30px",
                        padding: "0 11px",
                        borderRadius: "4px",
                        border: active ? "1px solid #17231d" : "1px solid #d8dbd0",
                        background: active ? "#17231d" : "#fcfcf9",
                        color: active ? "#ffffff" : "#1e293b",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: canEdit && autoEnabled ? "pointer" : "default",
                        opacity: autoEnabled ? 1 : 0.5,
                      }}
                    >
                      {d} {d === 1 ? "day" : "days"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Time Zone</label>
              <select
                value={autoTimeZone}
                onChange={(e) => setAutoTimeZone(e.target.value)}
                disabled={!canEdit || !autoEnabled}
                style={{
                  width: "100%",
                  height: "32px",
                  padding: "0 8px",
                  border: "1px solid #7b91ae",
                  borderRadius: "3px",
                  fontSize: "12.5px",
                  background: "#ffffff",
                  color: "#0b1f44",
                }}
              >
                {US_SCHEDULE_TIMEZONES.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "6px", alignItems: "end" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Hour</label>
                <select
                  value={autoHour}
                  onChange={(e) => setAutoHour(e.target.value)}
                  disabled={!canEdit || !autoEnabled}
                  style={{
                    height: "32px",
                    padding: "0 8px",
                    border: "1px solid #7b91ae",
                    borderRadius: "3px",
                    fontSize: "12.5px",
                    background: "#ffffff",
                    color: "#0b1f44",
                  }}
                >
                  {SCHEDULE_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>Minute</label>
                <select
                  value={autoMinute}
                  onChange={(e) => setAutoMinute(e.target.value)}
                  disabled={!canEdit || !autoEnabled}
                  style={{
                    height: "32px",
                    padding: "0 8px",
                    border: "1px solid #7b91ae",
                    borderRadius: "3px",
                    fontSize: "12.5px",
                    background: "#ffffff",
                    color: "#0b1f44",
                  }}
                >
                  {SCHEDULE_MINUTES.map((m) => (
                    <option key={m} value={m}>
                      :{m}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#17231d" }}>AM / PM</label>
                <div
                  style={{
                    display: "inline-flex",
                    height: "32px",
                    border: "1px solid #7b91ae",
                    borderRadius: "3px",
                    overflow: "hidden",
                    background: "#ffffff",
                  }}
                >
                  {(["AM", "PM"] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      disabled={!canEdit || !autoEnabled}
                      onClick={() => setAutoMeridiem(period)}
                      style={{
                        padding: "0 11px",
                        border: "none",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: canEdit && autoEnabled ? "pointer" : "default",
                        background: autoMeridiem === period ? "#17231d" : "#ffffff",
                        color: autoMeridiem === period ? "#ffffff" : "#334155",
                      }}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "8px",
                paddingTop: "6px",
                borderTop: "1px solid #dce6f4",
              }}
            >
              <button
                type="button"
                className="btn-secondary"
                disabled={runningCheck || !canEdit}
                onClick={handleRunAutoNow}
              >
                {runningCheck ? "Checking…" : "Run Auto-Check Now"}
              </button>
              <div style={{ display: "inline-flex", gap: "6px" }}>
                <button type="submit" className="btn-primary" disabled={!canEdit || savingAuto}>
                  {savingAuto ? "Saving…" : "Save Schedule"}
                </button>
                <button type="button" className="btn-secondary" onClick={onClose}>
                  Close
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface NexusStatesModalProps {
  orgId?: string;
  currentStates: string[];
  currentDetails?: Record<string, EcmNexusStateDetail>;
  initialFocusState?: string | null;
  onClose: () => void;
  onSave: (states: string[], details: Record<string, EcmNexusStateDetail>) => void | Promise<void>;
}

type NexusRegistrationStatus = "permit_active" | "in_progress" | "not_registered";

interface NexusStateDetailMeta {
  physical: boolean;
  economic: boolean;
  registration: NexusRegistrationStatus;
  effectiveDate: string;
  taxId: string;
}

const LEGACY_NEXUS_META_STORAGE_KEY = "saastaxcalc_nexus_state_meta_v1";

export function NexusStatesModal({
  orgId,
  currentStates,
  currentDetails,
  initialFocusState,
  onClose,
  onSave,
}: NexusStatesModalProps) {
  const [selected, setSelected] = useState<string[]>(() =>
    Array.from(new Set(currentStates.map((s) => s.toUpperCase())))
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "selected" | "not_selected" | "no_tax">("all");
  const [saving, setSaving] = useState(false);
  const modalRef = useRef<HTMLFormElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [focusedCode, setFocusedCode] = useState<string>(() => {
    const initUp = initialFocusState ? initialFocusState.trim().toUpperCase() : "";
    if (initUp && ALL_US_STATES_51.some((x) => x.code === initUp)) return initUp;
    const firstSel = currentStates.find((s) => ALL_US_STATES_51.some((x) => x.code === s.toUpperCase()));
    return firstSel ? firstSel.toUpperCase() : "CO";
  });
  const [metaMap, setMetaMap] = useState<Record<string, NexusStateDetailMeta>>(() => {
    const init: Record<string, NexusStateDetailMeta> = {};
    if (currentDetails && typeof currentDetails === "object") {
      for (const [rawCode, det] of Object.entries(currentDetails)) {
        if (!det || typeof det !== "object") continue;
        const up = rawCode.toUpperCase();
        const reg: NexusRegistrationStatus =
          det.registration === "permit_active" || det.registration === "in_progress" || det.registration === "not_registered"
            ? det.registration
            : det.registered === false
              ? "not_registered"
              : "permit_active";
        init[up] = {
          physical: Boolean(det.physical),
          economic: det.economic !== undefined ? Boolean(det.economic) : !det.physical,
          registration: reg,
          effectiveDate: typeof det.effectiveDate === "string" ? det.effectiveDate : "",
          taxId: typeof det.taxId === "string" ? det.taxId : "",
        };
      }
    }
    for (const code of currentStates) {
      const up = code.toUpperCase();
      if (!init[up]) {
        init[up] = {
          physical: false,
          economic: true,
          registration: "permit_active",
          effectiveDate: "",
          taxId: "",
        };
      }
    }
    return init;
  });

  // Remove legacy unscoped localStorage cache to prevent cross-entity permit/taxId leakage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(LEGACY_NEXUS_META_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }, [orgId]);

  // Accessible focus trap + Escape handling + restore trigger focus on close
  useEffect(() => {
    const previousActive = document.activeElement as HTMLElement | null;
    searchInputRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !modalRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previousActive?.focus?.();
    };
  }, [onClose, saving]);

  const getMeta = (code: string, isSel: boolean): NexusStateDetailMeta => {
    if (metaMap[code]) return metaMap[code];
    return {
      physical: false,
      economic: isSel,
      registration: isSel ? "permit_active" : "not_registered",
      effectiveDate: "",
      taxId: "",
    };
  };

  const updateMeta = (code: string, patch: Partial<NexusStateDetailMeta>) => {
    const isSel = selected.includes(code);
    const current = getMeta(code, isSel);
    const next = { ...current, ...patch };
    setMetaMap((prev) => ({ ...prev, [code]: next }));
    if ((next.physical || next.economic) && !isSel) {
      const st = ALL_US_STATES_51.find((s) => s.code === code);
      if (st && !st.noStateTax) {
        setSelected((prev) => Array.from(new Set([...prev, code])).sort());
      }
    }
  };

  const toggleState = (code: string) => {
    const st = ALL_US_STATES_51.find((s) => s.code === code);
    if (!st || st.noStateTax) return;
    setFocusedCode(code);
    setSelected((prev) => {
      const exists = prev.includes(code);
      if (exists) {
        return prev.filter((x) => x !== code);
      }
      setMetaMap((mPrev) => {
        if (mPrev[code]) return mPrev;
        return {
          ...mPrev,
          [code]: {
            physical: false,
            economic: true,
            registration: "permit_active",
            effectiveDate: "",
            taxId: "",
          },
        };
      });
      return [...prev, code].sort();
    });
  };

  const counts = useMemo(() => {
    const noTax = ALL_US_STATES_51.filter((s) => s.noStateTax).length;
    const selCount = selected.filter((c) => ALL_US_STATES_51.some((s) => s.code === c && !s.noStateTax)).length;
    const notSel = ALL_US_STATES_51.length - noTax - selCount;
    return { all: ALL_US_STATES_51.length, selected: selCount, notSelected: Math.max(0, notSel), noTax };
  }, [selected]);

  const filteredStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = ALL_US_STATES_51.filter((st) => {
      const isSel = selected.includes(st.code);
      if (filterTab === "selected" && !isSel) return false;
      if (filterTab === "not_selected" && (isSel || st.noStateTax)) return false;
      if (filterTab === "no_tax" && !st.noStateTax) return false;
      if (q && !st.name.toLowerCase().includes(q) && !st.code.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...base].sort((a, b) => {
      const aSel = selected.includes(a.code) ? 0 : a.noStateTax ? 2 : 1;
      const bSel = selected.includes(b.code) ? 0 : b.noStateTax ? 2 : 1;
      if (aSel !== bSel) return aSel - bSel;
      return a.name.localeCompare(b.name);
    });
  }, [searchQuery, filterTab, selected]);

  const focusedState = useMemo(
    () => ALL_US_STATES_51.find((s) => s.code === focusedCode) || ALL_US_STATES_51[0],
    [focusedCode]
  );
  const focusedIsSelected = selected.includes(focusedState.code);
  const focusedMeta = getMeta(focusedState.code, focusedIsSelected);
  const focusedVerifyInfo = useMemo(() => getStateVerifyInfo(focusedState.code), [focusedState.code]);

  const renderBasisBadge = (st: (typeof ALL_US_STATES_51)[number], isSel: boolean) => {
    if (st.noStateTax) {
      return <span className="ecm-nx-basis-pill">No statewide general sales tax</span>;
    }
    if (st.localTaxOnly && !isSel) {
      return <span className="ecm-nx-basis-pill is-local">Local tax rules</span>;
    }
    const m = getMeta(st.code, isSel);
    if (!isSel) {
      return <span className="ecm-nx-basis-pill">Not set</span>;
    }
    if (m.physical && m.economic) {
      return <span className="ecm-nx-basis-pill is-set">Physical + economic</span>;
    }
    if (m.physical) {
      return <span className="ecm-nx-basis-pill is-set">Physical</span>;
    }
    return <span className="ecm-nx-basis-pill is-set">Economic</span>;
  };

  const renderRegBadge = (st: (typeof ALL_US_STATES_51)[number], isSel: boolean) => {
    if (st.noStateTax) {
      return <span className="ecm-nx-reg-badge">— N/A</span>;
    }
    const m = getMeta(st.code, isSel);
    if (!isSel || m.registration === "not_registered") {
      return (
        <span className="ecm-nx-reg-badge">
          <span className="ecm-nx-reg-dot" />
          Not registered
        </span>
      );
    }
    if (m.registration === "in_progress") {
      return (
        <span className="ecm-nx-reg-badge is-progress">
          <span className="ecm-nx-reg-dot" />
          Registration in progress
        </span>
      );
    }
    return (
      <span className="ecm-nx-reg-badge is-active">
        <span className="ecm-nx-reg-dot" />
        Permit active
      </span>
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const detailsToSave: Record<string, EcmNexusStateDetail> = {};
    const codesToPersist = new Set<string>([
      ...selected.map((s) => s.toUpperCase()),
      ...Object.keys(metaMap),
    ]);
    for (const up of codesToPersist) {
      const isSel = selected.includes(up);
      const m = metaMap[up];
      const prev = currentDetails?.[up];
      if (!m && !prev) continue;
      if (m) {
        detailsToSave[up] = {
          ...(prev || {}),
          physical: m.physical,
          economic: m.economic,
          registration: m.registration,
          registered: m.registration === "permit_active",
          effectiveDate: m.effectiveDate,
          taxId: m.taxId.trim(),
        };
      } else if (isSel && prev) {
        detailsToSave[up] = prev;
      }
    }
    setSaving(true);
    try {
      await onSave(selected, detailsToSave);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const selectableVisible = filteredStates.filter((s) => !s.noStateTax);
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((s) => selected.includes(s.code));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      const removeSet = new Set(selectableVisible.map((s) => s.code));
      setSelected((prev) => prev.filter((c) => !removeSet.has(c)));
    } else {
      setSelected((prev) =>
        Array.from(new Set([...prev, ...selectableVisible.map((s) => s.code)])).sort()
      );
    }
  };

  return (
    <div
      className="ecm-nx-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ecm-nx-modal-title"
      onClick={() => { if (!saving) onClose(); }}
    >
      <form ref={modalRef} className="ecm-nx-modal" onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()}>
        <div className="ecm-nx-header">
          <div>
            <h2 id="ecm-nx-modal-title" className="ecm-nx-title">My Nexus States</h2>
            <p className="ecm-nx-subtitle">
              Choose where your business has sales tax nexus. Track registration separately from economic exposure.
            </p>
          </div>
          <button
            type="button"
            className="ecm-nx-close"
            disabled={saving}
            onClick={onClose}
            aria-label="Close My Nexus States"
          >
            <X size={17} />
          </button>
        </div>

        <div className="ecm-nx-banner">
          <Info size={16} />
          <span>
            Select states where you have physical presence or have established economic nexus. A state selection does not itself confirm registration.
          </span>
        </div>

        <div className="ecm-nx-body">
          <div className="ecm-nx-left">
            <div className="ecm-nx-search-wrap">
              <Search size={15} className="ecm-nx-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="ecm-nx-search"
                aria-label="Search states by name or abbreviation"
                placeholder="Search by state name or abbreviation"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="ecm-nx-filter-pills" role="tablist" aria-label="Filter states">
              <button
                type="button"
                className={`ecm-nx-pill ${filterTab === "all" ? "is-active" : ""}`}
                onClick={() => setFilterTab("all")}
              >
                All states ({counts.all})
              </button>
              <button
                type="button"
                className={`ecm-nx-pill ${filterTab === "selected" ? "is-active" : ""}`}
                onClick={() => setFilterTab("selected")}
              >
                Selected ({counts.selected})
              </button>
              <button
                type="button"
                className={`ecm-nx-pill ${filterTab === "not_selected" ? "is-active" : ""}`}
                onClick={() => setFilterTab("not_selected")}
              >
                Not selected ({counts.notSelected})
              </button>
              <button
                type="button"
                className={`ecm-nx-pill ${filterTab === "no_tax" ? "is-active" : ""}`}
                onClick={() => setFilterTab("no_tax")}
              >
                No statewide tax ({counts.noTax})
              </button>
            </div>

            <div className="ecm-nx-table-box">
              <table className="ecm-nx-table">
                <thead>
                  <tr>
                    <th style={{ width: "38px" }}>
                      <input
                        type="checkbox"
                        className="ecm-nx-checkbox"
                        aria-label="Select all visible sales-tax states"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisible}
                      />
                    </th>
                    <th>State</th>
                    <th>Nexus basis</th>
                    <th>Registration</th>
                    <th style={{ width: "28px" }} />
                  </tr>
                </thead>
                <tbody>
                  {filteredStates.map((st) => {
                    const isSel = selected.includes(st.code);
                    const isFocused = focusedState.code === st.code;
                    return (
                      <tr
                        key={st.code}
                        className={`${isFocused ? "is-focused" : ""} ${st.noStateTax ? "is-no-tax" : ""}`}
                        onClick={() => setFocusedCode(st.code)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="ecm-nx-checkbox"
                            disabled={Boolean(st.noStateTax)}
                            checked={isSel && !st.noStateTax}
                            aria-label={`Select ${st.name}`}
                            onChange={() => toggleState(st.code)}
                          />
                        </td>
                        <td>
                          <div className="ecm-nx-state-cell">
                            <span className="ecm-nx-state-code">{st.code}</span>
                            <span className="ecm-nx-state-name">{st.name}</span>
                          </div>
                        </td>
                        <td>{renderBasisBadge(st, isSel)}</td>
                        <td>{renderRegBadge(st, isSel)}</td>
                        <td style={{ textAlign: "right", color: "#8a9688" }}>
                          <ChevronRight size={15} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="ecm-nx-left-note">
              <Info size={13} />
              <span>
                State-specific thresholds and measurement periods vary. Open a state to review its current rule.
              </span>
            </div>
          </div>

          <div className="ecm-nx-detail">
            <div className="ecm-nx-detail-kicker">Selected state details</div>
            <div className="ecm-nx-detail-head">
              <h3 className="ecm-nx-detail-state">
                {focusedState.name} ({focusedState.code})
              </h3>
              {renderRegBadge(focusedState, focusedIsSelected)}
            </div>

            <div className="ecm-nx-detail-section">
              <div className="ecm-nx-detail-label">Nexus basis</div>
              <label className="ecm-nx-check-row">
                <input
                  type="checkbox"
                  disabled={Boolean(focusedState.noStateTax)}
                  checked={focusedIsSelected && focusedMeta.physical}
                  onChange={(e) => updateMeta(focusedState.code, { physical: e.target.checked })}
                />
                <span>Physical presence</span>
              </label>
              <label className="ecm-nx-check-row">
                <input
                  type="checkbox"
                  disabled={Boolean(focusedState.noStateTax)}
                  checked={focusedIsSelected && focusedMeta.economic}
                  onChange={(e) => updateMeta(focusedState.code, { economic: e.target.checked })}
                />
                <span>Economic threshold</span>
              </label>
            </div>

            <div className="ecm-nx-detail-section">
              <div className="ecm-nx-detail-label">Registration status</div>
              <label className="ecm-nx-check-row">
                <input
                  type="radio"
                  name="nx-reg-status"
                  disabled={Boolean(focusedState.noStateTax)}
                  checked={focusedIsSelected && focusedMeta.registration === "permit_active"}
                  onChange={() => updateMeta(focusedState.code, { registration: "permit_active" })}
                />
                <span>Permit active</span>
              </label>
              <label className="ecm-nx-check-row">
                <input
                  type="radio"
                  name="nx-reg-status"
                  disabled={Boolean(focusedState.noStateTax)}
                  checked={focusedIsSelected && focusedMeta.registration === "in_progress"}
                  onChange={() => updateMeta(focusedState.code, { registration: "in_progress" })}
                />
                <span>Registration in progress</span>
              </label>
              <label className="ecm-nx-check-row">
                <input
                  type="radio"
                  name="nx-reg-status"
                  disabled={Boolean(focusedState.noStateTax)}
                  checked={!focusedIsSelected || focusedMeta.registration === "not_registered"}
                  onChange={() => updateMeta(focusedState.code, { registration: "not_registered" })}
                />
                <span>Not registered</span>
              </label>
            </div>

            <div className="ecm-nx-inputs-grid">
              <div className="ecm-nx-input-group">
                <label htmlFor="nx-eff-date">Nexus effective date</label>
                <input
                  id="nx-eff-date"
                  type="date"
                  className="ecm-nx-input"
                  disabled={Boolean(focusedState.noStateTax)}
                  value={focusedMeta.effectiveDate}
                  onChange={(e) => updateMeta(focusedState.code, { effectiveDate: e.target.value })}
                />
              </div>
              <div className="ecm-nx-input-group">
                <label htmlFor="nx-tax-id">State tax ID</label>
                <input
                  id="nx-tax-id"
                  type="text"
                  className="ecm-nx-input"
                  disabled={Boolean(focusedState.noStateTax)}
                  placeholder="Enter state tax ID"
                  value={focusedMeta.taxId}
                  onChange={(e) => updateMeta(focusedState.code, { taxId: e.target.value })}
                />
              </div>
            </div>

            <div className="ecm-nx-guidance">
              <Info size={15} />
              <div>
                <div>
                  <strong>{focusedState.name} remote-seller threshold:</strong>{" "}
                  {focusedState.noStateTax
                    ? "No statewide general sales tax applies in this state."
                    : focusedState.localTaxOnly
                    ? `${focusedState.threshold} (local municipal sales tax rules apply).`
                    : `${focusedState.threshold} in annual sales. Confirm measurement period and applicability against current state guidance.`}
                </div>
                {focusedVerifyInfo?.url && (
                  <a
                    href={focusedVerifyInfo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ecm-nx-guidance-link"
                  >
                    View state guidance <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="ecm-nx-footer">
          <span className="ecm-nx-footer-note">Changes apply to your nexus footprint after saving.</span>
          <div className="ecm-nx-footer-actions">
            <button type="button" className="ecm-nx-btn-cancel" disabled={saving} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="ecm-nx-btn-save" disabled={saving}>
              {saving ? "Saving…" : "Save Nexus Footprint"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export interface CampaignDetailsModalProps {
  campaign: EcmCampaign;
  onClose: () => void;
  canManage?: boolean;
  onCancelCampaign?: (campaign: EcmCampaign) => Promise<void>;
  onRescheduleCampaign?: (campaign: EcmCampaign, newIso: string) => Promise<void>;
}

export function CampaignDetailsModal({
  campaign,
  onClose,
  canManage = false,
  onCancelCampaign,
  onRescheduleCampaign,
}: CampaignDetailsModalProps) {
  const defaultTz = "America/New_York";
  const initDate = campaign.scheduledAt ? new Date(campaign.scheduledAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const initParts = getTimeZoneDateParts(
    Number.isNaN(initDate.getTime()) ? new Date(Date.now() + 24 * 60 * 60 * 1000) : initDate,
    defaultTz
  );
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const initHour12 = String(initParts.hour % 12 === 0 ? 12 : initParts.hour % 12);
  const initMeridiem: "AM" | "PM" = initParts.hour >= 12 ? "PM" : "AM";
  const snappedMin = SCHEDULE_MINUTES.reduce((best, m) =>
    Math.abs(Number(m) - initParts.minute) < Math.abs(Number(best) - initParts.minute) ? m : best
  );

  const [showReschedule, setShowReschedule] = useState(false);
  const [timeZone, setTimeZone] = useState(defaultTz);
  const [scheduleDate, setScheduleDate] = useState(`${initParts.year}-${pad2(initParts.month)}-${pad2(initParts.day)}`);
  const [scheduleHour, setScheduleHour] = useState(initHour12);
  const [scheduleMinute, setScheduleMinute] = useState(snappedMin);
  const [scheduleMeridiem, setScheduleMeridiem] = useState<"AM" | "PM">(initMeridiem);
  const [busyAction, setBusyAction] = useState<"cancel" | "reschedule" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const scheduledUtcDate = useMemo(
    () => zonedDateTimeToUtcDate(scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone),
    [scheduleDate, scheduleHour, scheduleMinute, scheduleMeridiem, timeZone]
  );

  const canModifyScheduled = campaign.status === "scheduled" && campaign.id !== "camp_auto_cadence" && canManage;

  const handleCancel = async () => {
    if (!onCancelCampaign || busyAction) return;
    setActionError(null);
    setBusyAction("cancel");
    try {
      await onCancelCampaign(campaign);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel scheduled batch.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReschedule = async () => {
    if (!onRescheduleCampaign || busyAction || !scheduledUtcDate) return;
    if (scheduledUtcDate.getTime() <= Date.now() + 60 * 1000) {
      setActionError("Please choose a date and time at least 2 minutes in the future.");
      return;
    }
    setActionError(null);
    setBusyAction("reschedule");
    try {
      await onRescheduleCampaign(campaign, scheduledUtcDate.toISOString());
      setShowReschedule(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not reschedule batch.");
    } finally {
      setBusyAction(null);
    }
  };

  const getStatusBadge = (status: EcmCampaign["status"]) => {
    switch (status) {
      case "running":
        return <span className="ecm2-status-pill pending_review">Running</span>;
      case "scheduled":
        return <span className="ecm2-status-pill pending_review">Scheduled</span>;
      case "succeeded":
        return <span className="ecm2-status-pill valid">Done</span>;
      case "failed":
        return <span className="ecm2-status-pill expired">Failed</span>;
      case "canceled":
        return <span className="ecm2-status-pill expired">Canceled</span>;
      default:
        return <span className="ecm2-status-pill missing">{status}</span>;
    }
  };

  const getRecipientBadge = (status: EcmDeliveryStatus) => {
    switch (status) {
      case "delivered":
      case "sent":
        return <span className="ecm2-status-pill valid">{status === "delivered" ? "Delivered" : "Sent"}</span>;
      case "scheduled":
        return <span className="ecm2-status-pill pending_review">Scheduled</span>;
      case "queued":
        return <span className="ecm2-status-pill expiring_soon">In Progress</span>;
      case "failed":
        return <span className="ecm2-status-pill expired">Failed</span>;
      case "canceled":
        return <span className="ecm2-status-pill expired">Canceled</span>;
      default:
        return <span className="ecm2-status-pill missing">{status}</span>;
    }
  };

  const typeLabels: Record<EcmCampaign["type"], string> = {
    bulk_reminder: "Sent Manually",
    scheduled_campaign: "One-Time Schedule",
    auto_cadence: "Daily Auto-Reminder",
    initial_requests: "First Request",
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div className="ecm-modal" style={{ maxWidth: "680px" }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h3 className="panel-title" style={{ margin: 0 }}>{campaign.name}</h3>
            {getStatusBadge(campaign.status)}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer", display: "flex", alignItems: "center" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="panel-body" style={{ padding: "14px 16px" }}>
          {/* Metadata Summary */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "8px",
              padding: "10px 12px",
              background: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: "4px",
              marginBottom: "14px",
              fontSize: "12px",
            }}
          >
            <div>
              <span style={{ display: "block", color: "#64748b", fontSize: "11px", fontWeight: 600 }}>Type</span>
              <span style={{ fontWeight: 700, color: "#0f172a" }}>{typeLabels[campaign.type] || campaign.type}</span>
            </div>
            <div>
              <span style={{ display: "block", color: "#64748b", fontSize: "11px", fontWeight: 600 }}>
                {campaign.scheduledAt ? "Scheduled For" : "Date"}
              </span>
              <span style={{ fontWeight: 700, color: "#0f172a" }}>
                {campaign.scheduledAt
                  ? new Date(campaign.scheduledAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
                  : new Date(campaign.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </span>
            </div>
            <div>
              <span style={{ display: "block", color: "#64748b", fontSize: "11px", fontWeight: 600 }}>Recipients</span>
              <span style={{ fontWeight: 700, color: "#0f172a" }}>{campaign.totalRecipients}</span>
            </div>
            <div>
              <span style={{ display: "block", color: "#64748b", fontSize: "11px", fontWeight: 600 }}>Delivered / Failed</span>
              <span style={{ fontWeight: 700, color: campaign.failedCount > 0 ? "#b91c1c" : "#166534" }}>
                {campaign.sentCount} sent {campaign.failedCount > 0 ? `(${campaign.failedCount} failed)` : ""}
              </span>
            </div>
          </div>

          {/* Recipients Table */}
          <div style={{ marginBottom: "8px", fontSize: "12px", fontWeight: 700, color: "#17231d" }}>
            Recipients ({campaign.recipients.length})
          </div>
          <div
            className="sub-box"
            style={{ maxHeight: "280px", overflowY: "auto", border: "1px solid #cbd5e1", borderRadius: "3px" }}
          >
            <table className="ecm2-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left", fontSize: "11px", color: "#475569" }}>
                  <th style={{ padding: "6px 10px" }}>Recipient</th>
                  <th style={{ padding: "6px 10px" }}>State</th>
                  <th style={{ padding: "6px 10px" }}>Status</th>
                  <th style={{ padding: "6px 10px" }}>Sent / Detail</th>
                </tr>
              </thead>
              <tbody>
                {campaign.recipients.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: "16px", textAlign: "center", color: "#64748b", fontSize: "12px" }}>
                      No recipients recorded.
                    </td>
                  </tr>
                ) : (
                  campaign.recipients.map((r, i) => (
                    <tr key={r.logId || `${r.email}-${i}`} style={{ borderBottom: "1px solid #e2e8f0" }}>
                      <td style={{ padding: "6px 10px" }}>
                        <div style={{ fontWeight: 700, color: "#091d42", fontSize: "12px" }}>{r.customerName}</div>
                        <div style={{ fontSize: "11px", color: "#64748b" }}>{r.email}</div>
                      </td>
                      <td style={{ padding: "6px 10px" }}>
                        {r.stateCode ? <span className="ecm2-state-pill">{r.stateCode}</span> : "—"}
                      </td>
                      <td style={{ padding: "6px 10px" }}>
                        {getRecipientBadge(r.status)}
                      </td>
                      <td style={{ padding: "6px 10px", fontSize: "11px", color: r.error ? "#b91c1c" : "#64748b" }}>
                        {r.error
                          ? r.error
                          : r.sentAt
                            ? new Date(r.sentAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
                            : campaign.scheduledAt
                              ? "Scheduled"
                              : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {canModifyScheduled && showReschedule && onRescheduleCampaign && (
            <div
              style={{
                marginTop: "12px",
                padding: "10px 12px",
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: "4px",
                display: "grid",
                gap: "8px",
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <input
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  style={{ padding: "4px 8px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                />
                <select
                  value={scheduleHour}
                  onChange={(e) => setScheduleHour(e.target.value)}
                  style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                >
                  {SCHEDULE_HOURS.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <select
                  value={scheduleMinute}
                  onChange={(e) => setScheduleMinute(e.target.value)}
                  style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                >
                  {SCHEDULE_MINUTES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <select
                  value={scheduleMeridiem}
                  onChange={(e) => setScheduleMeridiem(e.target.value as "AM" | "PM")}
                  style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
                <select
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  style={{ padding: "4px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "4px" }}
                >
                  {US_SCHEDULE_TIMEZONES.map((tz) => (
                    <option key={tz.id} value={tz.id}>{tz.label}</option>
                  ))}
                </select>
              </div>
              {scheduledUtcDate && (
                <div style={{ fontSize: "11px", color: "#475569" }}>
                  New batch send time: <strong>{formatScheduledSummary(scheduledUtcDate, timeZone)}</strong>
                </div>
              )}
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReschedule()}
                  style={{ padding: "5px 12px", fontSize: "12px" }}
                >
                  {busyAction === "reschedule" ? "Saving..." : "Save New Time"}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={Boolean(busyAction)}
                  onClick={() => setShowReschedule(false)}
                  style={{ padding: "5px 12px", fontSize: "12px" }}
                >
                  Keep Original
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div style={{ marginTop: "10px", fontSize: "12px", color: "#b91c1c", fontWeight: 600 }}>
              {actionError}
            </div>
          )}

          <div style={{ marginTop: "14px", display: "flex", justifyContent: canModifyScheduled ? "space-between" : "flex-end", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {canModifyScheduled && (
              <div style={{ display: "flex", gap: "8px" }}>
                {onRescheduleCampaign && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={Boolean(busyAction)}
                    onClick={() => setShowReschedule((v) => !v)}
                    style={{ padding: "6px 12px", fontSize: "12px", fontWeight: 600 }}
                  >
                    Reschedule Batch
                  </button>
                )}
                {onCancelCampaign && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleCancel()}
                    style={{ padding: "6px 12px", fontSize: "12px", fontWeight: 600, color: "#b91c1c", borderColor: "#fca5a5" }}
                  >
                    {busyAction === "cancel" ? "Canceling..." : "Cancel Batch"}
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              style={{ padding: "6px 16px", fontSize: "12px", fontWeight: 700 }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

