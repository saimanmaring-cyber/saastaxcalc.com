"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Ban,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Info,
  Layers,
  MapPin,
  Search,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { ALL_US_STATES_51, EcmWorkspaceState } from "@/lib/ecm/ecmTypes";
import {
  MTC_PARTICIPATING_STATES,
  getStateComplianceRule,
  getStateReviewerCheatSheet,
  getStateValidityRule,
  getStateVerifyInfo,
  isSstState,
} from "@/lib/ecm/ecmStateRules";

export type FormsModeFilter = "ALL" | "NEXUS" | "UPLOAD_ONLY" | "SST" | "NO_TAX";

interface EcmFormsLibraryViewProps {
  ws: EcmWorkspaceState;
  formsSearch: string;
  onChangeFormsSearch: (value: string) => void;
  formsModeFilter: FormsModeFilter;
  onChangeFormsModeFilter: (mode: FormsModeFilter) => void;
  onOpenNexusModal: () => void;
  canEditNexus?: boolean;
}

type WorkflowDropdown = "ALL" | "esign_or_upload" | "upload_only" | "local" | "no_tax";
type SstDropdown = "ALL" | "SST" | "NON_SST";
type NexusDropdown = "ALL" | "NEXUS" | "NON_NEXUS";

function splitFormTitleAndCode(fullName: string): { title: string; subtitle: string } {
  const match = fullName.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return { title: match[1].trim(), subtitle: match[2].trim() };
  }
  return { title: fullName, subtitle: "" };
}

export function EcmFormsLibraryView({
  ws,
  formsSearch,
  onChangeFormsSearch,
  formsModeFilter,
  onChangeFormsModeFilter,
  onOpenNexusModal,
  canEditNexus = true,
}: EcmFormsLibraryViewProps) {
  const [workflowFilter, setWorkflowFilter] = useState<WorkflowDropdown>("ALL");
  const [sstFilter, setSstFilter] = useState<SstDropdown>("ALL");
  const [nexusFilter, setNexusFilter] = useState<NexusDropdown>("ALL");
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [selectedStateCode, setSelectedStateCode] = useState<string>("FL");
  const [showFormModal, setShowFormModal] = useState<boolean>(false);

  const nexusSet = useMemo(
    () => new Set((ws.nexusStates || []).map((s) => s.trim().toUpperCase()).filter(Boolean)),
    [ws.nexusStates]
  );
  const hasCustomNexus = nexusSet.size > 0;

  const isStateInNexus = (code: string, noStateTax?: boolean) => {
    if (noStateTax) return false;
    return hasCustomNexus ? nexusSet.has(code) : true;
  };

  const counts = useMemo(() => {
    let nexus = 0;
    let uploadOnly = 0;
    let sst = 0;
    let noTax = 0;
    for (const st of ALL_US_STATES_51) {
      const rule = getStateComplianceRule(st.code, "resale");
      if (st.noStateTax) {
        noTax++;
      } else {
        if (hasCustomNexus ? nexusSet.has(st.code) : true) nexus++;
        if (rule.submissionMode === "upload_only") uploadOnly++;
      }
      if (isSstState(st.code)) sst++;
    }
    return {
      total: ALL_US_STATES_51.length,
      nexus: hasCustomNexus ? nexusSet.size : nexus,
      uploadOnly,
      sst,
      noTax,
    };
  }, [hasCustomNexus, nexusSet]);

  const filteredStates = useMemo(() => {
    const list = ALL_US_STATES_51.filter((st) => {
      const rule = getStateComplianceRule(st.code, "resale");
      const sst = isSstState(st.code);
      const inNexus = isStateInNexus(st.code, st.noStateTax);

      // Primary 5-segment tab filter
      if (formsModeFilter === "NEXUS" && !inNexus) return false;
      if (formsModeFilter === "UPLOAD_ONLY" && (st.noStateTax || rule.submissionMode !== "upload_only")) {
        return false;
      }
      if (formsModeFilter === "SST" && !sst) return false;
      if (formsModeFilter === "NO_TAX" && !st.noStateTax) return false;

      // Secondary toolbar dropdowns
      if (workflowFilter === "no_tax" && !st.noStateTax) return false;
      if (workflowFilter === "local" && !st.localTaxOnly) return false;
      if (
        workflowFilter === "upload_only" &&
        (st.noStateTax || st.localTaxOnly || rule.submissionMode !== "upload_only")
      ) {
        return false;
      }
      if (
        workflowFilter === "esign_or_upload" &&
        (st.noStateTax || st.localTaxOnly || rule.submissionMode !== "esign_or_upload")
      ) {
        return false;
      }

      if (sstFilter === "SST" && !sst) return false;
      if (sstFilter === "NON_SST" && sst) return false;

      if (nexusFilter === "NEXUS" && !inNexus) return false;
      if (nexusFilter === "NON_NEXUS" && inNexus) return false;

      if (formsSearch.trim()) {
        const q = formsSearch.trim().toLowerCase();
        const hay = `${st.code} ${st.name} ${st.threshold} ${rule.officialFormName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) =>
      sortAsc ? a.code.localeCompare(b.code) : b.code.localeCompare(a.code)
    );
  }, [
    formsModeFilter,
    workflowFilter,
    sstFilter,
    nexusFilter,
    formsSearch,
    sortAsc,
    hasCustomNexus,
    nexusSet,
  ]);

  const activeState = useMemo(() => {
    const inFiltered = filteredStates.find((s) => s.code === selectedStateCode);
    if (inFiltered) return inFiltered;
    if (filteredStates.length > 0) return filteredStates[0];
    return ALL_US_STATES_51.find((s) => s.code === selectedStateCode) || ALL_US_STATES_51[0];
  }, [filteredStates, selectedStateCode]);

  const activeRule = useMemo(
    () => getStateComplianceRule(activeState.code, "resale"),
    [activeState.code]
  );
  const activeVerify = useMemo(
    () => getStateVerifyInfo(activeState.code),
    [activeState.code]
  );
  const activeValidity = useMemo(
    () => getStateValidityRule(activeState.code, "resale"),
    [activeState.code]
  );
  const activeCheatSheet = useMemo(
    () => getStateReviewerCheatSheet(activeState.code, activeRule.officialFormName),
    [activeState.code, activeRule.officialFormName]
  );
  const activeInNexus = isStateInNexus(activeState.code, activeState.noStateTax);
  const activeSst = isSstState(activeState.code);
  const parsedDoc = splitFormTitleAndCode(activeRule.officialFormName);

  const handleSelectTab = (mode: FormsModeFilter) => {
    onChangeFormsModeFilter(mode);
  };

  const getWorkflowBadge = (st: (typeof ALL_US_STATES_51)[number], submissionMode: string) => {
    if (st.noStateTax) {
      return { cls: "is-muted", label: "No Sales Tax", detailLabel: "No statewide sales tax" };
    }
    if (st.localTaxOnly) {
      return { cls: "is-local", label: "Local verification", detailLabel: "Local verification · ARSSTC" };
    }
    if (submissionMode === "upload_only") {
      return {
        cls: "is-upload",
        label: "State-Issued / Upload Only",
        detailLabel: "State-issued form · Upload only",
      };
    }
    return {
      cls: "is-esign",
      label: "E-Sign or Upload",
      detailLabel: "E-Sign or Upload",
    };
  };

  const activeWorkflowBadge = getWorkflowBadge(activeState, activeRule.submissionMode);
  const acceptedFormSource = activeState.noStateTax
    ? "No state exemption certificate required"
    : activeState.localTaxOnly
      ? "Local municipal exemption (ARSSTC)"
      : activeRule.submissionMode === "upload_only"
        ? "Official state-issued form"
        : activeSst
          ? "Buyer-completed state form or SST Form F0003"
          : "Buyer-completed or uploaded form";

  const portalHref = activeVerify?.url || activeCheatSheet.officialReferenceUrl;

  const tabs: { id: FormsModeFilter; label: string }[] = [
    { id: "ALL", label: `All Jurisdictions (${counts.total})` },
    {
      id: "NEXUS",
      label: hasCustomNexus ? `My Nexus States (${counts.nexus})` : `Taxable States (${counts.nexus})`,
    },
    { id: "UPLOAD_ONLY", label: "State-Issued Only" },
    { id: "SST", label: `SST States (${counts.sst})` },
    { id: "NO_TAX", label: `No Sales Tax (${counts.noTax})` },
  ];

  return (
    <div className="ecm2-fl-page">
      {/* Page Header */}
      <div className="ecm2-fl-header">
        <div className="ecm2-fl-header-text">
          <h1 className="ecm2-page-title ecm2-fl-title">Forms Library &amp; State Rules</h1>
          <p className="ecm2-fl-subtitle">
            Browse official state forms, buyer rules, and direct state tax ID lookup links.
          </p>
        </div>
        <button
          type="button"
          className="ecm2-fl-config-btn"
          onClick={onOpenNexusModal}
          disabled={!canEditNexus}
          title={canEditNexus ? "Choose the states where your business has sales tax nexus" : "Only workspace admins can edit nexus states"}
        >
          <Settings size={15} />
          <span>Configure My Nexus States</span>
        </button>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="ecm2-fl-kpi-grid">
        <button
          type="button"
          className={`ecm2-fl-kpi-card ${formsModeFilter === "ALL" ? "is-active" : ""}`}
          onClick={() => handleSelectTab("ALL")}
        >
          <span className="ecm2-fl-kpi-icon">
            <FileText size={20} />
          </span>
          <span className="ecm2-fl-kpi-text">
            <strong className="ecm2-fl-kpi-num">{counts.total}</strong>
            <span className="ecm2-fl-kpi-label">Jurisdictions</span>
          </span>
        </button>

        <button
          type="button"
          className={`ecm2-fl-kpi-card ${formsModeFilter === "NEXUS" ? "is-active" : ""}`}
          onClick={() => handleSelectTab("NEXUS")}
        >
          <span className="ecm2-fl-kpi-icon">
            <MapPin size={20} />
          </span>
          <span className="ecm2-fl-kpi-text">
            <strong className="ecm2-fl-kpi-num">{counts.nexus}</strong>
            <span className="ecm2-fl-kpi-label">
              {hasCustomNexus ? "My Nexus States" : "Taxable States"}
            </span>
          </span>
        </button>

        <button
          type="button"
          className={`ecm2-fl-kpi-card ${formsModeFilter === "SST" ? "is-active" : ""}`}
          onClick={() => handleSelectTab("SST")}
        >
          <span className="ecm2-fl-kpi-icon">
            <Layers size={20} />
          </span>
          <span className="ecm2-fl-kpi-text">
            <strong className="ecm2-fl-kpi-num">{counts.sst}</strong>
            <span className="ecm2-fl-kpi-label">SST States</span>
          </span>
        </button>

        <button
          type="button"
          className={`ecm2-fl-kpi-card ${formsModeFilter === "NO_TAX" ? "is-active" : ""}`}
          onClick={() => handleSelectTab("NO_TAX")}
        >
          <span className="ecm2-fl-kpi-icon">
            <Ban size={20} />
          </span>
          <span className="ecm2-fl-kpi-text">
            <strong className="ecm2-fl-kpi-num">{counts.noTax}</strong>
            <span className="ecm2-fl-kpi-label">No Sales Tax</span>
          </span>
        </button>
      </div>

      {/* 5-Segment Filter Tab Bar */}
      <div className="ecm2-fl-seg-bar" role="tablist" aria-label="Jurisdiction filters">
        {tabs.map((tab) => {
          const isAct = formsModeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isAct}
              className={`ecm2-fl-seg-tab ${isAct ? "is-active" : ""}`}
              onClick={() => handleSelectTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Split: State Directory + Detail Inspector */}
      <div className="ecm2-fl-split">
        {/* Left: State Directory Card */}
        <section className="ecm2-fl-dir-card">
          <div className="ecm2-fl-card-head">
            <h2 className="ecm2-fl-card-title">
              State Directory ({filteredStates.length} Jurisdiction{filteredStates.length === 1 ? "" : "s"})
            </h2>
          </div>

          <div className="ecm2-fl-toolbar">
            <div className="ecm2-fl-search-box">
              <Search size={14} className="ecm2-fl-search-icon" />
              <input
                type="text"
                placeholder="Search state, form number or rule..."
                value={formsSearch}
                onChange={(e) => onChangeFormsSearch(e.target.value)}
              />
              {formsSearch && (
                <button
                  type="button"
                  className="ecm2-fl-search-clear"
                  aria-label="Clear search"
                  onClick={() => onChangeFormsSearch("")}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <select
              className="ecm2-fl-select"
              value={workflowFilter}
              onChange={(e) => setWorkflowFilter(e.target.value as WorkflowDropdown)}
              aria-label="Filter by workflow"
            >
              <option value="ALL">Workflow: All</option>
              <option value="esign_or_upload">Workflow: E-Sign or Upload</option>
              <option value="upload_only">Workflow: State-Issued</option>
              <option value="local">Workflow: Local</option>
              <option value="no_tax">Workflow: No Tax</option>
            </select>

            <select
              className="ecm2-fl-select"
              value={sstFilter}
              onChange={(e) => setSstFilter(e.target.value as SstDropdown)}
              aria-label="Filter by SST participation"
            >
              <option value="ALL">SST: All</option>
              <option value="SST">SST: Member ({counts.sst})</option>
              <option value="NON_SST">SST: Non-Member</option>
            </select>

            <select
              className="ecm2-fl-select"
              value={nexusFilter}
              onChange={(e) => setNexusFilter(e.target.value as NexusDropdown)}
              aria-label="Filter by nexus status"
            >
              <option value="ALL">Nexus: All</option>
              <option value="NEXUS">Nexus: In-Nexus</option>
              <option value="NON_NEXUS">Nexus: Outside Nexus</option>
            </select>
          </div>

          <div className="ecm2-fl-table-wrap">
            {filteredStates.length === 0 ? (
              <div className="ecm2-fl-empty">
                No jurisdictions match your current search or filter.
              </div>
            ) : (
              <table className="ecm2-fl-table">
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        className="ecm2-fl-sort-btn"
                        onClick={() => setSortAsc((v) => !v)}
                        title="Sort states alphabetically"
                      >
                        <span>State</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>Nexus Threshold</th>
                    <th>Certificate Workflow</th>
                    <th>Required Form / Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStates.map((st) => {
                    const rule = getStateComplianceRule(st.code, "resale");
                    const verify = getStateVerifyInfo(st.code);
                    const cheat = getStateReviewerCheatSheet(st.code, rule.officialFormName);
                    const sst = isSstState(st.code);
                    const badge = getWorkflowBadge(st, rule.submissionMode);
                    const isSelected = activeState.code === st.code;
                    const ruleUrl = verify?.url || cheat.officialReferenceUrl;

                    return (
                      <tr
                        key={st.code}
                        className={`ecm2-fl-row ${isSelected ? "is-selected" : ""}`}
                        onClick={() => setSelectedStateCode(st.code)}
                      >
                        <td className="ecm2-fl-state-cell">
                          <span className="ecm2-fl-state-name">
                            <strong>{st.code}</strong> — {st.name}
                          </span>
                          {sst && (
                            <span
                              className="ecm2-fl-sst-tag"
                              title="Streamlined Sales Tax member state (accepts Form F0003)"
                            >
                              SST
                            </span>
                          )}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {st.noStateTax ? (
                            <span className="ecm2-fl-muted">No Tax</span>
                          ) : (
                            <a
                              href={ruleUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ecm2-fl-rule-link"
                              title={`2026 Economic Nexus Threshold: ${st.threshold}`}
                            >
                              <span>View rule</span>
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </td>
                        <td>
                          <span className={`ecm2-fl-wf-pill ${badge.cls}`}>{badge.label}</span>
                        </td>
                        <td className="ecm2-fl-form-cell">{rule.officialFormName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right: Selected State Detail Inspector */}
        <aside className="ecm2-fl-detail-card" aria-label="Selected state details">
          <div className="ecm2-fl-card-head ecm2-fl-detail-head">
            <h2 className="ecm2-fl-card-title">
              {activeState.name} ({activeState.code})
            </h2>
            {activeState.noStateTax ? (
              <span className="ecm2-fl-nexus-badge is-muted">No Sales Tax</span>
            ) : activeInNexus ? (
              <button
                type="button"
                className="ecm2-fl-nexus-badge is-active"
                onClick={onOpenNexusModal}
                disabled={!canEditNexus}
                title={canEditNexus ? "Click to edit your Nexus States" : "Only workspace admins can edit nexus states"}
              >
                <CheckCircle2 size={13} />
                <span>{hasCustomNexus ? "My Nexus State" : "Taxable State"}</span>
              </button>
            ) : (
              <button
                type="button"
                className="ecm2-fl-nexus-badge is-inactive"
                onClick={onOpenNexusModal}
                disabled={!canEditNexus}
                title={canEditNexus ? "Click to add to your Nexus States" : "Only workspace admins can edit nexus states"}
              >
                <span>Outside Nexus</span>
              </button>
            )}
          </div>

          <div className="ecm2-fl-detail-body">
            <dl className="ecm2-fl-kv-list">
              <div className="ecm2-fl-kv-row">
                <dt>Certificate workflow</dt>
                <dd>
                  <span className={`ecm2-fl-wf-pill ${activeWorkflowBadge.cls}`}>
                    {activeWorkflowBadge.detailLabel}
                  </span>
                </dd>
              </div>

              <div className="ecm2-fl-kv-row">
                <dt>Required document</dt>
                <dd className="ecm2-fl-doc-dd">
                  <strong>{parsedDoc.title}</strong>
                  {parsedDoc.subtitle && <span>{parsedDoc.subtitle}</span>}
                </dd>
              </div>

              <div className="ecm2-fl-kv-row">
                <dt>Nexus threshold</dt>
                <dd className="ecm2-fl-threshold-val">{activeState.threshold}</dd>
              </div>

              <div className="ecm2-fl-kv-row">
                <dt>Official verification</dt>
                <dd>
                  {activeState.noStateTax ? (
                    <span className="ecm2-fl-muted">Not required (No Tax)</span>
                  ) : activeVerify ? (
                    <a
                      href={activeVerify.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ecm2-fl-verify-btn"
                    >
                      <ExternalLink size={12} />
                      <span>{activeVerify.label}</span>
                    </a>
                  ) : (
                    <span className="ecm2-fl-muted">Good-faith / phone verify</span>
                  )}
                </dd>
              </div>

              <div className="ecm2-fl-kv-row">
                <dt>Accepted form source</dt>
                <dd>{acceptedFormSource}</dd>
              </div>

              <div className="ecm2-fl-kv-row">
                <dt>Rule source</dt>
                <dd className="ecm2-fl-source-dd">
                  <span>Official state tax authority</span>
                  <a
                    href={activeCheatSheet.officialReferenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ecm2-fl-source-link"
                  >
                    <span>Source details</span>
                    <ExternalLink size={11} />
                  </a>
                </dd>
              </div>

              <div className="ecm2-fl-kv-row">
                <dt>Last reviewed</dt>
                <dd className="ecm2-fl-muted">{activeCheatSheet.lastVerified || "Not recorded"}</dd>
              </div>
            </dl>

            <div className="ecm2-fl-detail-actions">
              <button
                type="button"
                className="ecm2-fl-btn-primary"
                onClick={() => setShowFormModal(true)}
              >
                <FileText size={14} />
                <span>View Form</span>
              </button>
              {(() => {
                const code = activeState.code.toUpperCase();
                const blankPdf =
                  code === "CA"
                    ? { href: "/forms/ca-cdtfa-230.pdf", label: "Download Blank PDF" }
                    : code === "TX"
                      ? { href: "/forms/tx-01-339.pdf", label: "Download Blank PDF" }
                      : code === "NY"
                        ? { href: "/forms/ny-st-120.pdf", label: "Download Blank PDF" }
                        : isSstState(code)
                          ? { href: "/forms/sst-f0003.pdf", label: "Download Blank SST PDF" }
                          : MTC_PARTICIPATING_STATES.has(code)
                            ? { href: "/forms/mtc-uniform.pdf", label: "Download Blank MTC PDF" }
                            : null;
                return blankPdf ? (
                  <a
                    href={blankPdf.href}
                    download
                    className="ecm2-fl-btn-secondary"
                  >
                    <Download size={14} />
                    <span>{blankPdf.label}</span>
                  </a>
                ) : null;
              })()}
              <a
                href={portalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="ecm2-fl-btn-secondary"
              >
                <ExternalLink size={14} />
                <span>Open Official Portal</span>
              </a>
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Info & Note Banner */}
      <div className="ecm2-fl-info-banner">
        <div className="ecm2-fl-info-left">
          <Info size={18} className="ecm2-fl-info-icon" />
          <p>
            <strong>State rules can differ by exemption type and transaction.</strong> Confirm the
            current requirement with the official state authority.
          </p>
        </div>
        <div className="ecm2-fl-info-divider" aria-hidden="true" />
        <div className="ecm2-fl-info-right">
          <p>
            <strong>Note:</strong> A state-issued form is the form a state provides. It is not
            always the same as the forms the state accepts, and SST participation does not mean
            every exemption type is accepted.
          </p>
        </div>
      </div>

      {/* State Form & Reviewer Guidance Modal */}
      {showFormModal && (
        <div
          className="ecm2-rem-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeState.name} form and reviewer guidance`}
          onClick={() => setShowFormModal(false)}
        >
          <div
            className="ecm2-fl-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ecm2-fl-card-head ecm2-fl-modal-head">
              <div className="ecm2-fl-modal-title-wrap">
                <ShieldCheck size={16} />
                <h3 className="ecm2-fl-card-title">
                  {activeState.name} ({activeState.code}) — Form &amp; Reviewer Guide
                </h3>
              </div>
              <button
                type="button"
                className="ecm2-fl-modal-close"
                aria-label="Close"
                onClick={() => setShowFormModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ecm2-fl-modal-body">
              <div className="ecm2-fl-modal-summary">
                <div>
                  <span className="ecm2-fl-modal-k">Required Form</span>
                  <strong>{activeRule.officialFormName}</strong>
                </div>
                <div>
                  <span className="ecm2-fl-modal-k">Validity / Renewal</span>
                  <strong>{activeValidity.shortLabel}</strong>
                </div>
                <div>
                  <span className="ecm2-fl-modal-k">Economic Nexus Threshold</span>
                  <strong>{activeState.threshold}</strong>
                </div>
              </div>

              {activeRule.issuerNote && (
                <div className="ecm2-fl-modal-note">
                  <strong>Issuer Requirement:</strong> {activeRule.issuerNote}
                </div>
              )}

              <div className="ecm2-fl-modal-section">
                <h4>Statutory Validity Rule</h4>
                <p>{activeValidity.statutoryNote}</p>
              </div>

              <div className="ecm2-fl-modal-section">
                <h4>Mandatory Reviewer Checks</h4>
                <ul>
                  {activeCheatSheet.mandatoryChecks.map((item) => (
                    <li key={item.id}>{item.label}</li>
                  ))}
                </ul>
              </div>

              {activeCheatSheet.recommendedChecks.length > 0 && (
                <div className="ecm2-fl-modal-section">
                  <h4>Recommended Internal Checks</h4>
                  <ul>
                    {activeCheatSheet.recommendedChecks.map((item) => (
                      <li key={item.id}>{item.label}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="ecm2-fl-modal-disclaimer">{activeCheatSheet.disclaimer}</p>
            </div>

            <div className="ecm2-fl-modal-footer">
              <a
                href={activeCheatSheet.officialReferenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ecm2-fl-btn-primary"
              >
                <ExternalLink size={14} />
                <span>{activeCheatSheet.officialReferenceLabel}</span>
              </a>
              <button
                type="button"
                className="ecm2-fl-btn-secondary"
                onClick={() => setShowFormModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
