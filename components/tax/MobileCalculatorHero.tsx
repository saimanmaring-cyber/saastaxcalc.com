"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronRight,
  FileText,
  Info,
  Percent,
  RotateCcw,
} from "lucide-react";
import {
  CA_RATES,
  CO_RATES,
  SoftwareType,
  StateCode,
  calculateSaasTax,
  formatCurrency,
  formatPct,
} from "@/lib/tax/taxData";

const SOFTWARE_TYPE_HINTS: Record<SoftwareType, string> = {
  prewritten_saas:
    "Prewritten software is generally covered by the California and Colorado changes starting January 1, 2027; check the product, transaction, exemptions, and local rules.",
  custom_software:
    "A custom-software exclusion may apply when the product meets the statute's definition. A custom SOW or configuration alone does not establish it.",
  co_negotiated:
    "A qualifying negotiated license may affect Colorado state-administered tax. Review bargaining, agreement, timing, and separate local rules.",
  non_ca_deploy:
    "Use outside California may receive different treatment. Confirm sourcing, purchaser records, use facts, and any required certificate.",
  exempt_digital:
    "Some digital products or infrastructure may be excluded. Confirm the product fits the applicable statutory definition and conditions.",
};

function CaliforniaOutlineSvg({ active }: { active: boolean }) {
  return (
    <svg
      width="16"
      height="18"
      viewBox="0 0 24 28"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M5.5 2.5H13.5L13 8.8L20.5 18.2L19 24.5L14.2 24L11.8 20.5L9.2 19L7.6 14.5L5.5 10.2L4.2 6.5L5.5 2.5Z"
        stroke={active ? "#FFFFFF" : "#1C3529"}
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ColoradoOutlineSvg({ active }: { active: boolean }) {
  return (
    <svg
      width="18"
      height="14"
      viewBox="0 0 28 20"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M3 3L25 4.2L26 17.5L2 16.5L3 3Z"
        stroke={active ? "#FFFFFF" : "#1C3529"}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M10.5 3L12.3 8.2L17.5 10L12.3 11.8L10.5 17L8.7 11.8L3.5 10L8.7 8.2L10.5 3Z"
        fill="#C2953F"
      />
      <path
        d="M18.2 14L19.1 16.4L21.5 17.3L19.1 18.2L18.2 20.6L17.3 18.2L14.9 17.3L17.3 16.4L18.2 14Z"
        fill="#C2953F"
      />
    </svg>
  );
}

interface MobileCalculatorHeroProps {
  initialState?: StateCode;
  initialCity?: string;
  title?: string;
  subtitle?: string;
}

export default function MobileCalculatorHero({
  initialState = "CA",
  initialCity,
  title,
  subtitle,
}: MobileCalculatorHeroProps = {}) {
  const [state, setState] = useState<StateCode>(initialState);
  const [cityName, setCityName] = useState<string>(
    initialCity || (initialState === "CO" ? "Denver" : "San Francisco")
  );
  const [invoiceStr, setInvoiceStr] = useState<string>("");
  const [annualSalesStr, setAnnualSalesStr] = useState<string>("");
  const [softwareType, setSoftwareType] = useState<SoftwareType>("prewritten_saas");
  const [exceedsFiveMillion, setExceedsFiveMillion] = useState<boolean>(false);
  const [showSoftwareHint, setShowSoftwareHint] = useState<boolean>(false);
  const [hasCalculated, setHasCalculated] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  const cityList = state === "CA" ? CA_RATES : CO_RATES;
  const selectedCity = useMemo(() => {
    return cityList.find((c) => c.city === cityName) || cityList[0];
  }, [cityList, cityName]);

  const invoiceAmount = useMemo(() => {
    const trimmed = invoiceStr.trim();
    if (trimmed.startsWith("-")) return 0;
    const cleaned = trimmed.replace(/[^0-9.]/g, "");
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [invoiceStr]);

  const annualSales = useMemo(() => {
    const trimmed = annualSalesStr.trim();
    if (!trimmed || trimmed.startsWith("-")) return null;
    const cleaned = trimmed.replace(/[^0-9.]/g, "");
    if (!cleaned) return null;
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }, [annualSalesStr]);

  const result = useMemo(() => {
    return calculateSaasTax({
      state,
      cityRate: selectedCity,
      invoiceAmount,
      annualSales,
      softwareType,
      exceedsFiveMillion,
    });
  }, [state, selectedCity, invoiceAmount, annualSales, softwareType, exceedsFiveMillion]);

  const handleStateSwitch = (nextState: StateCode) => {
    setState(nextState);
    const nextList = nextState === "CA" ? CA_RATES : CO_RATES;
    setCityName(nextList[0].city);
    if (nextState === "CA" && softwareType === "co_negotiated") {
      setSoftwareType("prewritten_saas");
    }
    if (nextState === "CO" && softwareType === "non_ca_deploy") {
      setSoftwareType("prewritten_saas");
    }
    if (nextState === "CO") {
      setExceedsFiveMillion(false);
    }
  };

  const handleReset = () => {
    setInvoiceStr("");
    setAnnualSalesStr("");
    setSoftwareType("prewritten_saas");
    setExceedsFiveMillion(false);
    setHasCalculated(false);
    setCopied(false);
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    setHasCalculated(true);
  };

  const handleCopySummary = async () => {
    const summaryLines = [
      `SaaSTaxCalc.com — 2027 SaaS Sales Tax Estimate`,
      `Jurisdiction: ${selectedCity.city}, ${state} (${state === "CA" ? "SB 122" : "HB 26-1223"})`,
      `Invoice Amount: ${formatCurrency(invoiceAmount)}`,
      `Combined Rate: ${formatPct(result.effectiveRate)} (State ${formatPct(result.stateRate)} + Local ${formatPct(result.localRate)})`,
      `Estimated Tax: ${formatCurrency(result.totalTax)}`,
      `Economic Nexus: ${result.nexusLabel} — ${result.nexusDescription}`,
      `Liability: ${result.liabilityLabel} — ${result.liabilityDescription}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summaryLines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = summaryLines;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        setCopied(ok);
        if (ok) setTimeout(() => setCopied(false), 2200);
      } catch {
        setCopied(false);
      }
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const { generateTaxSummaryPdf } = await import("@/lib/tax/pdfGenerator");
      const bytes = await generateTaxSummaryPdf({
        state,
        cityRate: selectedCity,
        invoiceAmount,
        annualSales,
        softwareType,
        exceedsFiveMillion,
        result,
      });
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const citySlug = selectedCity.city.replace(/[^a-zA-Z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      a.href = url;
      a.download = `SaaSTaxCalc-${state}-${citySlug}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 2500);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const isCoNegotiated = state === "CO" && softwareType === "co_negotiated";

  return (
    <section id="mob-calculator" className="mob-home-only" aria-label="Mobile SaaS Sales Tax Calculator">
      {/* Centered Hero Title */}
      <div className="mob-hero-head">
        {/* Mobile is the only viewport where this hero renders, so it owns the H1 there.
            The desktop H1 lives inside .desk-home-only, which is display:none under 768px. */}
        <h2 className="mob-hero-title">{title || "Sales Tax Calculator"}</h2>
        <p className="mob-hero-sub">
          {subtitle ? (
            subtitle
          ) : (
            <>
              CA SB 122 <span aria-hidden="true">|</span> CO HB 26-1223
            </>
          )}
        </p>
      </div>

      {/* 2027 Update Announcement Pill */}
      <Link href="/about/" className="mob-update-pill">
        <SparkleIcon />
        <span className="mob-update-text">
          <strong>2027 Update:</strong> CA CDTFA changes &amp; CO DOR DR 1002.
        </span>
        <ChevronRight size={14} color="#294C3A" style={{ flexShrink: 0 }} />
      </Link>

      {/* Main White Bordered Calculator Card */}
      <form className="mob-calc-card" onSubmit={handleCalculate}>
        {/* State Segmented Control */}
        <div className="mob-state-seg" role="tablist" aria-label="Select state">
          <button
            type="button"
            role="tab"
            aria-selected={state === "CA"}
            className={`mob-state-tab ${state === "CA" ? "active" : ""}`}
            onClick={() => handleStateSwitch("CA")}
          >
            <CaliforniaOutlineSvg active={state === "CA"} />
            <span>California</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={state === "CO"}
            className={`mob-state-tab ${state === "CO" ? "active" : ""}`}
            onClick={() => handleStateSwitch("CO")}
          >
            <ColoradoOutlineSvg active={state === "CO"} />
            <span>Colorado</span>
          </button>
        </div>

        {/* STEPS 1-3 WITH VERTICAL TIMELINE RAIL */}
        <div className="mob-steps-timeline">
          {/* STEP 1: Transaction Details */}
          <div className="mob-step-block mob-step-has-rail">
            <div className="mob-step-header">
              <span className="mob-step-badge">1</span>
              <span className="mob-step-title">Transaction Details</span>
            </div>

            <div className="mob-field-rows">
              <div className="mob-field-row">
                <label htmlFor="mob-city" className="mob-field-label">
                  City
                </label>
                <div className="mob-select-wrap">
                  <select
                    id="mob-city"
                    className="mob-select"
                    value={selectedCity.city}
                    onChange={(e) => setCityName(e.target.value)}
                  >
                    {cityList.map((c) => (
                      <option key={c.city} value={c.city}>
                        {c.city === "Aurora" ? "Aurora — Arapahoe County" : c.city} ({formatPct(c.totalRate)})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="mob-select-chevron" aria-hidden="true" />
                </div>
              </div>

              <div className="mob-field-row">
                <label htmlFor="mob-invoice" className="mob-field-label">
                  Invoice (USD)
                </label>
                <input
                  id="mob-invoice"
                  type="text"
                  inputMode="decimal"
                  className="mob-input"
                  placeholder="e.g. 10,000.00"
                  value={invoiceStr}
                  onChange={(e) => setInvoiceStr(e.target.value)}
                />
              </div>

              <div className="mob-field-row">
                <label htmlFor="mob-annual-sales" className="mob-field-label">
                  Annual Sales
                </label>
                <input
                  id="mob-annual-sales"
                  type="text"
                  inputMode="decimal"
                  className="mob-input"
                  placeholder="e.g. 600,000"
                  value={annualSalesStr}
                  onChange={(e) => setAnnualSalesStr(e.target.value)}
                />
              </div>
            </div>
            <div className="mob-step-inner-divider" />
          </div>

          {/* STEP 2: Software */}
          <div className="mob-step-block mob-step-has-rail">
            <div className="mob-step-header">
              <span className="mob-step-badge">2</span>
              <span className="mob-step-title">Software</span>
            </div>

            <div className="mob-field-rows">
              <div className="mob-field-row">
                <div className="mob-field-label-with-info">
                  <label htmlFor="mob-software-type" className="mob-field-label">
                    Software Type
                  </label>
                  <button
                    type="button"
                    className="mob-info-btn"
                    aria-label="Explain software type"
                    aria-expanded={showSoftwareHint}
                    onClick={() => setShowSoftwareHint((v) => !v)}
                  >
                    <Info size={12} />
                  </button>
                </div>
                <div className="mob-select-wrap">
                  <select
                    id="mob-software-type"
                    className="mob-select"
                    value={softwareType}
                    onChange={(e) => setSoftwareType(e.target.value as SoftwareType)}
                  >
                    <option value="prewritten_saas">Prewritten SaaS (review taxability)</option>
                    <option value="custom_software">Potential custom-software exclusion (verify)</option>
                    {state === "CO" ? (
                      <option value="co_negotiated">CO negotiated-license exclusion (state-level review)</option>
                    ) : (
                      <option value="non_ca_deploy">Use solely outside CA (verify sourcing)</option>
                    )}
                    <option value="exempt_digital">Digital goods (verify classification)</option>
                  </select>
                  <ChevronDown size={14} className="mob-select-chevron" aria-hidden="true" />
                </div>
              </div>
              {showSoftwareHint && (
                <p className="mob-inline-hint">{SOFTWARE_TYPE_HINTS[softwareType]}</p>
              )}
            </div>
            <div className="mob-step-inner-divider" />
          </div>

          {/* STEP 3: Revenue Check */}
          <div className="mob-step-block">
            <div className="mob-step-header">
              <span className="mob-step-badge">3</span>
              <span className="mob-step-title">
                {state === "CA" ? "Revenue Check" : "Contract Check"}
              </span>
            </div>

            <div className="mob-field-rows">
              <div className="mob-field-row">
                <span className="mob-field-label">
                  {state === "CA" ? "> $5M?" : "Signed MSA?"}
                </span>
                <div className="mob-radio-group" role="radiogroup" aria-label={state === "CA" ? "Annual buyer receipts over $5M" : "Signed negotiated MSA"}>
                  <label className="mob-radio-option">
                    <input
                      type="radio"
                      name="mob-rev-check"
                      checked={state === "CA" ? exceedsFiveMillion : isCoNegotiated}
                      onChange={() => {
                        if (state === "CA") setExceedsFiveMillion(true);
                        else setSoftwareType("co_negotiated");
                      }}
                    />
                    <span className="mob-radio-dot" aria-hidden="true" />
                    <span>Yes</span>
                  </label>

                  <label className="mob-radio-option">
                    <input
                      type="radio"
                      name="mob-rev-check"
                      checked={state === "CA" ? !exceedsFiveMillion : !isCoNegotiated}
                      onChange={() => {
                        if (state === "CA") setExceedsFiveMillion(false);
                        else if (softwareType === "co_negotiated") setSoftwareType("prewritten_saas");
                      }}
                    />
                    <span className="mob-radio-dot" aria-hidden="true" />
                    <span>No</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mob-step-divider" />

        {/* Action Buttons Row */}
        <div className="mob-action-row">
          <button type="submit" className="mob-btn-calc">
            <Calculator size={15} strokeWidth={2.1} />
            <span>Calculate Tax</span>
          </button>
          <button type="button" className="mob-btn-reset" onClick={handleReset}>
            <RotateCcw size={13} strokeWidth={2.1} />
            <span>Reset</span>
          </button>
        </div>

        {/* Live Calculation Result Panel (appears when Calculate is tapped or an amount is entered) */}
        {(hasCalculated || invoiceAmount > 0) && (
          <div className="mob-result-box" aria-live="polite">
            <div className="mob-result-top">
              <div>
                <div className="mob-result-kicker">
                  Illustrative Tax Amount ({selectedCity.city}, {state})
                </div>
                <div className="mob-result-amount">{formatCurrency(result.totalTax)}</div>
              </div>
              <div className="mob-result-rate-pill">
                {formatPct(result.effectiveRate)}
              </div>
            </div>

            <div className="mob-result-meta">
              <span>
                State: <strong>{formatPct(result.stateRate)}</strong> · Local:{" "}
                <strong>{formatPct(result.localRate)}</strong>
              </span>
              <span>
                Illustrative Total: <strong>{formatCurrency(invoiceAmount + result.totalTax)}</strong>
              </span>
            </div>

            <div className="mob-result-badges">
              <span
                className={`mob-res-badge ${
                  result.nexusStatus === "triggered"
                    ? "red"
                    : result.nexusStatus === "below"
                    ? "green"
                    : "neutral"
                }`}
              >
                Nexus: {result.nexusLabel}
              </span>
              <span
                className={`mob-res-badge ${
                  result.liabilityStatus === "vendor"
                    ? "green"
                    : result.liabilityStatus === "buyer_direct_pay" || result.liabilityStatus === "review_direct_pay" || result.liabilityStatus === "review"
                    ? "amber"
                    : "neutral"
                }`}
              >
                {result.liabilityLabel}
              </span>
            </div>

            <div className="mob-result-actions">
              <button type="button" className="mob-res-btn" onClick={handleCopySummary}>
                {copied ? "Copied ✓" : "Copy Summary"}
              </button>
              <button
                type="button"
                className="mob-res-btn primary"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
              >
                {downloadingPdf ? "Preparing PDF…" : "Download PDF"}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Bottom 3 Quick-Link Pill Buttons */}
      <div className="mob-quick-pills">
        <Link href="/" className="mob-quick-pill">
          <BookOpen size={15} strokeWidth={2} />
          <span>Exemptions</span>
        </Link>
        <Link
          href={
            state === "CO"
              ? "/colorado-saas-sales-tax-calculator/"
              : "/california-saas-sales-tax-calculator/"
          }
          className="mob-quick-pill"
        >
          <Percent size={15} strokeWidth={2.2} />
          <span>Rate Lookup</span>
        </Link>
        <Link href="/colorado-saas-sales-tax-calculator/" className="mob-quick-pill">
          <FileText size={15} strokeWidth={2} />
          <span>DR 1002 Guide</span>
        </Link>
      </div>

      {/* Subtle Footer Tagline with Flanking Hairlines */}
      <div className="mob-tagline-row">
        <span className="mob-tagline-line" aria-hidden="true" />
        <span className="mob-tagline-text">
          California &amp; Colorado SaaS Sales Tax Calculator for Businesses
        </span>
        <span className="mob-tagline-line" aria-hidden="true" />
      </div>
    </section>
  );
}
