"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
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

interface TaxCalculatorWidgetProps {
  initialState?: StateCode;
  initialCity?: string;
}

export default function TaxCalculatorWidget({
  initialState = "CA",
  initialCity,
}: TaxCalculatorWidgetProps) {
  const [state, setState] = useState<StateCode>(initialState);
  const defaultCity =
    initialCity || (initialState === "CA" ? CA_RATES[0].city : CO_RATES[0].city);
  const [cityName, setCityName] = useState<string>(defaultCity);
  const [invoiceStr, setInvoiceStr] = useState<string>("");
  const [annualSalesStr, setAnnualSalesStr] = useState<string>("");
  const [softwareType, setSoftwareType] =
    useState<SoftwareType>("prewritten_saas");
  const [exceedsFiveMillion, setExceedsFiveMillion] = useState<boolean>(false);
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
  }, [
    state,
    selectedCity,
    invoiceAmount,
    annualSales,
    softwareType,
    exceedsFiveMillion,
  ]);

  const handleStateChange = (nextState: StateCode) => {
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
    setCopied(false);
  };

  const handleCalculateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invoiceAmount === 0) {
      document.getElementById("calc-invoice")?.focus();
      return;
    }
    const outEl = document.getElementById("estimated-tax-output");
    if (outEl && window.innerWidth <= 768) {
      outEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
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
      const amtTag = invoiceAmount > 0 ? `-${Math.round(invoiceAmount)}` : "";
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      a.href = url;
      a.download = `SaaSTaxCalc-${state}-${citySlug}${amtTag}-${stamp}.pdf`;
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

  const nexusBadgeClass =
    result.nexusStatus === "triggered"
      ? "badge badge-red"
      : result.nexusStatus === "below"
      ? "badge badge-green"
      : "badge badge-neutral";

  const liabilityBadgeClass =
    result.liabilityStatus === "vendor"
      ? "badge badge-green"
      : result.liabilityStatus === "buyer_direct_pay" || result.liabilityStatus === "review_direct_pay" || result.liabilityStatus === "review"
      ? "badge badge-amber"
      : result.liabilityStatus === "exempt"
      ? "badge badge-neutral"
      : "badge badge-neutral";

  return (
    <section className="calc-grid" aria-label="2027 SaaS Sales Tax Calculator">
      {/* Left Input Card */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Sales Tax Calculator</h2>
          <span className="panel-meta">CA SB 122 &nbsp;|&nbsp; CO HB 26-1223</span>
        </div>

        <form className="panel-body" onSubmit={handleCalculateSubmit}>
          <div className="form-row">
            <span className="form-label">State</span>
            <div className="radio-group" role="radiogroup" aria-label="State">
              <label className="radio-pill">
                <input
                  type="radio"
                  name="state"
                  checked={state === "CA"}
                  onChange={() => handleStateChange("CA")}
                />
                <span>
                  <span className="desk-txt">California (SB 122)</span>
                  <span className="mob-txt">California</span>
                </span>
              </label>
              <label className="radio-pill">
                <input
                  type="radio"
                  name="state"
                  checked={state === "CO"}
                  onChange={() => handleStateChange("CO")}
                />
                <span>
                  <span className="desk-txt">Colorado (HB 26-1223)</span>
                  <span className="mob-txt">Colorado</span>
                </span>
              </label>
            </div>
          </div>

          <div className="form-row">
            <label htmlFor="calc-city" className="form-label">
              <span className="desk-txt">Customer City</span>
              <span className="mob-txt">City</span>
            </label>
            <select
              id="calc-city"
              className="field-select"
              value={selectedCity.city}
              onChange={(e) => setCityName(e.target.value)}
            >
              {cityList.map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city === "Aurora" ? "Aurora — Arapahoe County" : c.city} ({formatPct(c.totalRate)})
                </option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <label htmlFor="calc-invoice" className="form-label">
              <span className="desk-txt">Invoice Amount (USD)</span>
              <span className="mob-txt">Invoice (USD)</span>
            </label>
            <input
              id="calc-invoice"
              type="text"
              inputMode="decimal"
              className="field-input"
              placeholder="e.g. 10,000.00"
              value={invoiceStr}
              onChange={(e) => setInvoiceStr(e.target.value)}
            />
          </div>

          <div className="form-row">
            <label htmlFor="calc-annual" className="form-label">
              <span className="desk-txt">
                Annual State Sales
                <br />
                (All Customers)
              </span>
              <span className="mob-txt">Annual Sales</span>
            </label>
            <input
              id="calc-annual"
              type="text"
              inputMode="decimal"
              className="field-input"
              placeholder={
                state === "CA" ? "e.g. 600,000 (CA $500k test)" : "e.g. 150,000 (CO $100k test)"
              }
              value={annualSalesStr}
              onChange={(e) => setAnnualSalesStr(e.target.value)}
            />
          </div>

          <div className="form-row">
            <label htmlFor="calc-software" className="form-label">
              Software Type
              <span className="info-tip">
                <button
                  type="button"
                  className="info-dot"
                  aria-label="What does this software type mean?"
                >
                  i
                </button>
                <span className="info-bubble" role="tooltip">
                  {SOFTWARE_TYPE_HINTS[softwareType]}
                </span>
              </span>
            </label>
            <select
              id="calc-software"
              className="field-select"
              value={softwareType}
              onChange={(e) => setSoftwareType(e.target.value as SoftwareType)}
            >
              <option value="prewritten_saas">Prewritten SaaS (review taxability)</option>
              <option value="custom_software">Potential custom-software exclusion (verify)</option>
              {state === "CO" && (
                <option value="co_negotiated">
                  CO negotiated-license exclusion (state-level review)
                </option>
              )}
              {state === "CA" && (
                <option value="non_ca_deploy">
                  Use solely outside CA (verify sourcing and records)
                </option>
              )}
              <option value="exempt_digital">
                Digital goods / infrastructure (verify classification)
              </option>
            </select>
          </div>

          {state === "CA" && (
            <div className="form-row">
              <span className="form-label">
                <span className="desk-txt">Single-Buyer Sales &gt; $5M?</span>
                <span className="mob-txt">&gt; $5M?</span>
              </span>
              <div
                className="radio-group"
                role="radiogroup"
                aria-label="Single-Buyer Sales greater than 5 million dollars"
              >
                <label className="radio-pill">
                  <input
                    type="radio"
                    name="fiveM"
                    checked={exceedsFiveMillion === true}
                    onChange={() => setExceedsFiveMillion(true)}
                  />
                  <span>Yes</span>
                </label>
                <label className="radio-pill">
                  <input
                    type="radio"
                    name="fiveM"
                    checked={exceedsFiveMillion === false}
                    onChange={() => setExceedsFiveMillion(false)}
                  />
                  <span>No</span>
                </label>
              </div>
            </div>
          )}

          <div className="btn-row">
            <button type="submit" className="btn-primary">
              Calculate
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleReset}
            >
              Reset
            </button>
          </div>
        </form>
      </div>

      {/* Right Output Card */}
      <div className="panel" id="estimated-tax-output">
        <div className="panel-header">
          <h2 className="panel-title">Illustrative SaaS Tax (2027)</h2>
        </div>

        <div className="panel-body">
          <div className="tax-highlight">
            <div className="tax-label">Amount at selected rate:</div>
            <div className="tax-line">
              <span className="tax-amount">{formatCurrency(result.totalTax)}</span>
              <span className="tax-pct">({formatPct(result.effectiveRate)})</span>
            </div>
          </div>

          <div className="sub-box">
            <div className="sub-box-head">Rate Breakdown</div>
            <table className="rate-table">
              <tbody>
                <tr>
                  <td>
                    {state === "CA" ? "California State Tax" : "Colorado State Tax"}
                  </td>
                  <td className="val">{formatPct(result.stateRate)}</td>
                </tr>
                <tr>
                  <td>
                    {selectedCity.city} {state === "CA" ? "District" : "Local / District"}
                  </td>
                  <td className="val">{formatPct(result.localRate)}</td>
                </tr>
                <tr className="total-row">
                  <td>Total Rate</td>
                  <td className="val">{formatPct(result.effectiveRate)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="sub-box allow-overflow">
            <div className="sub-box-head">Nexus &amp; Liability</div>
            <p className="nexus-desc">
              This calculator uses a selected city rate and limited inputs. It
              does not look up the customer&apos;s street address or determine
              taxability, nexus, or legal liability. Confirm the current rate
              and applicable rules before invoicing.
            </p>
            <div className="nexus-body">
              <div className="nexus-row">
                <strong>Economic Nexus:</strong>
                <span className="info-tip">
                  <button
                    type="button"
                    className="info-dot"
                    aria-label="What is Economic Nexus?"
                  >
                    i
                  </button>
                  <span className="info-bubble" role="tooltip">
                    This simplified screen compares one entered sales amount
                    with a threshold. It does not check every nexus factor,
                    period, exclusion, or local rule. Confirm the applicable
                    state test before making a registration decision.
                  </span>
                </span>
                <span className={nexusBadgeClass}>{result.nexusLabel}</span>
                <p className="nexus-desc">{result.nexusDescription}</p>
              </div>
              <div className="nexus-row">
                <strong>
                  Liability ({state === "CA" ? "CA SB 122" : "CO HB 26-1223"}):
                </strong>
                <span className="info-tip">
                  <button
                    type="button"
                    className="info-dot"
                    aria-label="What is Tax Liability?"
                  >
                    i
                  </button>
                  <span className="info-bubble" role="tooltip">
                    {state === "CA"
                      ? "A preliminary indicator only. California's $5M rule has specific retailer-purchaser, permit, certificate, waiver, and insurer conditions. This calculator does not determine legal liability."
                      : "A preliminary indicator only. Nexus, product treatment, sourcing, exemptions, and local rules can affect the result. This calculator does not determine legal liability."}
                  </span>
                </span>
                <span className={liabilityBadgeClass}>{result.liabilityLabel}</span>
                <p className="nexus-desc">{result.liabilityDescription}</p>
              </div>
                {state === "CO" && softwareType === "co_negotiated" && (
                <div className="home-rule-note">
                  <strong>Local tax review:</strong> This estimate separates
                  the selected state treatment from the local sample. Colorado
                  local administration and exemption treatment vary; confirm
                  each applicable jurisdiction and address-level rate with{" "}
                  <a
                    href="https://tax.colorado.gov/SUTS-info"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "underline", fontWeight: 600 }}
                  >
                    Colorado SUTS GIS
                  </a>
                  .
                </div>
              )}
              <div
                style={{
                  marginTop: "6px",
                  fontSize: "11.5px",
                  color: "#46534a",
                  lineHeight: 1.4,
                }}
              >
                <strong>Address-level rate check:</strong> The city rate is a
                static example, not an address lookup.{" "}
                {selectedCity.county.includes("/")
                  ? `${selectedCity.city} spans multiple counties (${selectedCity.county}) with different local tax rates across county lines. `
                  : ""}
                Confirm the current rate for the purchaser&apos;s address with{" "}
                {state === "CA" ? (
                  <a
                    href="https://maps.cdtfa.ca.gov/"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "underline" }}
                  >
                    CDTFA Address Lookup
                  </a>
                ) : (
                  <a
                    href="https://tax.colorado.gov/SUTS-info"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "underline" }}
                  >
                    Colorado SUTS Address Lookup
                  </a>
                )}
                .
              </div>
              {result.nexusStatus === "triggered" && (
                <div
                  style={{
                    marginTop: "8px",
                    padding: "7px 10px",
                    background: "#EAF0E4",
                    border: "1px solid #A3C2A2",
                    borderRadius: "4px",
                    fontSize: "12.5px",
                    color: "#1C3529",
                  }}
                >
                  <strong>You likely have 2027 nexus</strong> —{" "}
                  <Link
                    href="/best-saas-sales-tax-software/"
                    style={{ fontWeight: 700, textDecoration: "underline" }}
                  >
                    Compare the best SaaS sales tax software for your ARR &rarr;
                  </Link>
                </div>
              )}
              <div
                style={{
                  marginTop: "8px",
                  padding: "8px 10px",
                  background: "#F8FAF4",
                  border: "1px solid #CDD6C6",
                  borderRadius: "5px",
                  fontSize: "12px",
                  color: "#222B24",
                  lineHeight: 1.45,
                }}
              >
                <strong>
                  {result.isExempt
                    ? "Review the records and rules for this selected treatment:"
                    : result.liabilityStatus === "buyer_direct_pay"
                    ? "Document this exemption for audits:"
                    : result.liabilityStatus === "review_direct_pay"
                    ? "Review direct-payment documents and eligibility:"
                    : "Have tax-exempt B2B buyers?"}
                </strong>{" "}
                {result.isExempt ? null : <>Collect signed{" "}
                {state === "CA"
                  ? "CA CDTFA-230 resale or $5M Direct-Pay exemption certificates"
                  : "CO Form DR 5002 or negotiated-license records"}{" "}
                with zero buyer login.{" "}</>}
                <Link
                  href="https://app.saastaxcalc.com/signup/"
                  style={{ color: "#2C5C43", fontWeight: 700, textDecoration: "underline" }}
                >
                  Start 14-day free trial ($0 today) →
                </Link>
              </div>
            </div>
          </div>

          <div className="output-foot" style={{ gap: "6px" }}>
            <button
              type="button"
              className="copy-btn"
              onClick={handleCopySummary}
            >
              {copied ? "Copied ✓" : "Copy Tax Summary"}
            </button>
            <button
              type="button"
              className="copy-btn"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
            >
              {downloadingPdf ? "Generating PDF…" : "Download PDF"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
