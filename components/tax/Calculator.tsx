'use client';

import React, { useState, useMemo } from 'react';
import caRatesData from '@/data/ca_rates.json';
import coRatesData from '@/data/co_rates.json';
import { generateCFOAuditPDF, AuditReportData } from '@/lib/tax/pdfGenerator';
import { ChevronDown, Download, Check, RefreshCw } from 'lucide-react';

export interface RateItem {
  city: string;
  county: string;
  stateRate: number;
  districtRate: number;
  totalRate: number;
}

interface CalculatorProps {
  selectedState: 'CA' | 'CO';
  onStateChange: (state: 'CA' | 'CO') => void;
  selectedCityName: string;
  onCityChange: (city: string) => void;
}

export function Calculator({
  selectedState,
  onStateChange,
  selectedCityName,
  onCityChange,
}: CalculatorProps) {
  // Input states (default to exact numbers in both screenshots: $10,000 and $620,000)
  const [invoiceAmountStr, setInvoiceAmountStr] = useState<string>('$ 10,000');
  const [annualSalesStr, setAnnualSalesStr] = useState<string>('$ 620,000');
  const [softwareType, setSoftwareType] = useState<string>('Prewritten SaaS (Taxable)');
  const [singleBuyerOver5M, setSingleBuyerOver5M] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfSuccess, setPdfSuccess] = useState<boolean>(false);

  // Available rates based on selected state
  const availableRates: RateItem[] = useMemo(() => {
    return selectedState === 'CA' ? caRatesData : coRatesData;
  }, [selectedState]);

  // Current selected city rate item
  const currentCityRate: RateItem = useMemo(() => {
    const found = availableRates.find(
      (r) => r.city.toLowerCase() === selectedCityName.toLowerCase()
    );
    if (found) return found;
    return availableRates[0];
  }, [availableRates, selectedCityName]);

  // Parse dollar input strings (handling $ prefix, commas, spaces)
  const parseNumeric = (val: string): number => {
    const clean = val.replace(/[\$,\s]/g, '').trim();
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  };

  const invoiceAmount = parseNumeric(invoiceAmountStr);
  const annualSales = parseNumeric(annualSalesStr);

  // Software type taxability
  const isTaxableSoftware =
    softwareType === 'Prewritten SaaS (Taxable)' ||
    softwareType === 'Digital Goods / API Data Services (Taxable)';

  // Calculated rates
  const effectiveRate = isTaxableSoftware ? currentCityRate.totalRate : 0;
  const taxAmount = invoiceAmount * effectiveRate;

  // Nexus calculation
  const nexusThreshold = selectedState === 'CA' ? 500000 : 100000;
  const nexusTriggered = annualSales >= nexusThreshold;
  const nexusPercentage = Math.round((annualSales / nexusThreshold) * 100);

  // Liability calculations
  let liabilityStatus = 'Vendor Collects';
  let liabilityBadgeColor = 'bg-[#dcfce7] text-[#166534] border-[#86efac]';
  let liabilityNote = '';

  if (selectedState === 'CA') {
    if (singleBuyerOver5M) {
      liabilityStatus = 'Buyer Direct-Pay (HCVT)';
      liabilityBadgeColor = 'bg-[#dbeafe] text-[#1e40af] border-[#93c5fd]';
      liabilityNote = 'Single-buyer sales > $5M. Direct-pay rules shift collection liability to buyer.';
    } else {
      liabilityStatus = 'Vendor Collects';
      liabilityBadgeColor = 'bg-[#dcfce7] text-[#166534] border-[#86efac]';
      liabilityNote = 'Single-buyer sales ≤ $5M. Buyer direct-pay does not apply.';
    }
  } else {
    // Colorado
    if (!isTaxableSoftware) {
      liabilityStatus = 'Exempt Transaction';
      liabilityBadgeColor = 'bg-[#dcfce7] text-[#166534] border-[#86efac]';
      liabilityNote = 'Software classified as custom/negotiated license exempt under HB 26-1223.';
    } else {
      liabilityStatus = 'Vendor Collects';
      liabilityBadgeColor = 'bg-[#dcfce7] text-[#166534] border-[#86efac]';
      liabilityNote = 'Standard SaaS subscription sourcing applies to Colorado customer destination.';
    }
  }

  // Handle formatting on blur with $ prefix
  const handleAmountBlur = (val: string, setter: (v: string) => void) => {
    const num = parseNumeric(val);
    setter(`$ ${num.toLocaleString('en-US')}`);
  };

  const handleReset = () => {
    onStateChange('CA');
    onCityChange('San Francisco');
    setInvoiceAmountStr('$ 10,000');
    setAnnualSalesStr('$ 620,000');
    setSoftwareType('Prewritten SaaS (Taxable)');
    setSingleBuyerOver5M(false);
  };

  // PDF Export
  const handleDownloadPDF = async () => {
    try {
      setIsGeneratingPdf(true);
      const auditData: AuditReportData = {
        state: selectedState === 'CA' ? 'California' : 'Colorado',
        statute: selectedState === 'CA' ? 'California SB 122' : 'Colorado HB 26-1223',
        city: currentCityRate.city,
        county: currentCityRate.county,
        invoiceAmount,
        annualSales,
        softwareType,
        singleBuyerOver5M,
        stateRate: currentCityRate.stateRate,
        districtRate: currentCityRate.districtRate,
        totalRate: currentCityRate.totalRate,
        taxAmount,
        nexusTriggered,
        nexusThreshold,
        nexusPercentage,
        liabilityStatus,
        liabilityNote,
      };

      const pdfBytes = await generateCFOAuditPDF(auditData);
      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SaaSTaxCalc_${selectedState}_${currentCityRate.city.replace(/\s+/g, '_')}_Audit.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setPdfSuccess(true);
      setTimeout(() => setPdfSuccess(false), 4000);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 mb-6">
      {/* ============================================================== */}
      {/* LEFT CARD: Sales Tax Calculator                                */}
      {/* ============================================================== */}
      <div className="md:col-span-7 border border-[#b4c7e0] rounded-md bg-white shadow-xs overflow-hidden flex flex-col justify-between">
        {/* Card Header Bar: Soft baby blue tint (exact match from images) */}
        <div>
          <div className="bg-[#dce7f9] px-4 py-2 border-b border-[#cbd5e1] flex items-center justify-between">
            <h2 className="font-classic-serif font-bold text-[16px] text-[#0f172a] tracking-tight">
              Sales Tax Calculator
            </h2>
            <span className="hidden md:inline text-[12.5px] text-[#475569] font-medium tracking-tight">
              CA SB 122 &nbsp;|&nbsp; CO HB 26-1223
            </span>
          </div>

          {/* Form Content */}
          <div className="p-4 sm:p-5 space-y-3.5 text-[13.5px] text-slate-800">
            {/* Field 1: State */}
            <div>
              <label className="block font-bold text-[13px] text-slate-900 mb-1.5">
                State
              </label>

              {/* State Radio Buttons as pill/card boxes (Identical to Mobile screenshot & responsive) */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onStateChange('CA');
                    onCityChange('San Francisco');
                  }}
                  className={`w-full py-1.5 px-3 rounded-md flex items-center gap-2.5 cursor-pointer text-left transition-colors ${
                    selectedState === 'CA'
                      ? 'border border-blue-600 bg-white shadow-2xs'
                      : 'border border-slate-300 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selectedState === 'CA'
                        ? 'border-blue-600 bg-white'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {selectedState === 'CA' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                    )}
                  </span>
                  <span className="font-medium text-[13px] text-slate-900 truncate">
                    California (SB 122)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onStateChange('CO');
                    onCityChange('Denver');
                  }}
                  className={`w-full py-1.5 px-3 rounded-md flex items-center gap-2.5 cursor-pointer text-left transition-colors ${
                    selectedState === 'CO'
                      ? 'border border-blue-600 bg-white shadow-2xs'
                      : 'border border-slate-300 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selectedState === 'CO'
                        ? 'border-blue-600 bg-white'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {selectedState === 'CO' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                    )}
                  </span>
                  <span className="font-normal text-[13px] text-slate-800 truncate">
                    Colorado
                  </span>
                </button>
              </div>
            </div>

            {/* Field 2: Customer City */}
            <div>
              <label className="block font-bold text-[13px] text-slate-900 mb-1">
                Customer City
              </label>
              <div className="relative">
                <select
                  value={currentCityRate.city}
                  onChange={(e) => onCityChange(e.target.value)}
                  className="w-full appearance-none bg-white border border-slate-300 rounded-md px-3 py-2 pr-9 text-[13.5px] text-slate-900 focus:outline-none focus:border-blue-600 cursor-pointer shadow-2xs"
                >
                  {availableRates.map((r) => (
                    <option key={r.city} value={r.city}>
                      {r.city} ({(r.totalRate * 100).toFixed(3).replace(/\.?0+$/, '')}%)
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-700">
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Field 3: Invoice / Subscription Amount (USD) */}
            <div>
              <label className="block font-bold text-[13px] text-slate-900 mb-1">
                Invoice / Subscription Amount (USD)
              </label>
              <input
                type="text"
                value={invoiceAmountStr}
                onChange={(e) => setInvoiceAmountStr(e.target.value)}
                onBlur={() => handleAmountBlur(invoiceAmountStr, setInvoiceAmountStr)}
                className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-[13.5px] text-slate-900 focus:outline-none focus:border-blue-600 shadow-2xs"
              />
            </div>

            {/* Field 4: Annual State Sales (All Customers) */}
            <div>
              <label className="block font-bold text-[13px] text-slate-900 mb-1">
                Annual State Sales (All Customers)
              </label>
              <input
                type="text"
                value={annualSalesStr}
                onChange={(e) => setAnnualSalesStr(e.target.value)}
                onBlur={() => handleAmountBlur(annualSalesStr, setAnnualSalesStr)}
                className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-[13.5px] text-slate-900 focus:outline-none focus:border-blue-600 shadow-2xs"
              />
            </div>

            {/* Field 5: Software Type */}
            <div>
              <label className="block font-bold text-[13px] text-slate-900 mb-1">
                Software Type
              </label>
              <div className="relative">
                <select
                  value={softwareType}
                  onChange={(e) => setSoftwareType(e.target.value)}
                  className="w-full appearance-none bg-white border border-slate-300 rounded-md px-3 py-2 pr-9 text-[13.5px] text-slate-900 focus:outline-none focus:border-blue-600 cursor-pointer shadow-2xs"
                >
                  <option value="Prewritten SaaS (Taxable)">
                    Prewritten SaaS (Taxable)
                  </option>
                  <option value="Custom Software (Review Exclusion)">
                    Potential custom-software exclusion (verify)
                  </option>
                  <option value="Professional Services / Implementation (Review)">
                    Separately stated services (review treatment)
                  </option>
                  <option value="Digital Goods / API Data Services (Taxable)">
                    Digital Goods / API Data Services (Taxable)
                  </option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-700">
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Field 6: Single-Buyer Sales Over $5M? */}
            <div>
              <label className="block font-bold text-[13px] text-slate-900 mb-1.5">
                Single-Buyer Sales Over $5M?
              </label>
              <div className="flex items-center gap-6">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <span
                    onClick={() => setSingleBuyerOver5M(true)}
                    className={`w-4 h-4 rounded-full border flex items-center justify-center cursor-pointer ${
                      singleBuyerOver5M === true
                        ? 'border-blue-600 bg-white'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {singleBuyerOver5M === true && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                    )}
                  </span>
                  <span
                    onClick={() => setSingleBuyerOver5M(true)}
                    className="text-[13.5px] text-slate-800"
                  >
                    Yes
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <span
                    onClick={() => setSingleBuyerOver5M(false)}
                    className={`w-4 h-4 rounded-full border flex items-center justify-center cursor-pointer ${
                      singleBuyerOver5M === false
                        ? 'border-blue-600 bg-white'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {singleBuyerOver5M === false && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                    )}
                  </span>
                  <span
                    onClick={() => setSingleBuyerOver5M(false)}
                    className="text-[13.5px] font-medium text-slate-900"
                  >
                    No
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Buttons Section (Adaptive for both mobile & desktop) */}
        <div className="p-4 sm:p-5 pt-1">
          {/* Mobile Button: Full width "Calculate Tax" matching mobile screenshot */}
          <div className="md:hidden">
            <button
              type="button"
              onClick={() => {}}
              className="w-full bg-[#0052cc] hover:bg-[#1d4ed8] text-white font-bold py-2.5 px-4 rounded-md text-[15px] shadow-xs text-center transition-colors cursor-pointer"
            >
              Calculate Tax
            </button>
          </div>

          {/* Desktop Button Row matching desktop screenshot */}
          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => {}}
              className="bg-[#0052cc] hover:bg-[#1d4ed8] text-white font-semibold px-6 py-2 rounded-xs text-[13.5px] shadow-xs transition-colors cursor-pointer"
            >
              Calculate (Live)
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="bg-[#f1f5f9] hover:bg-[#e2e8f0] border border-[#cbd5e1] text-slate-800 font-semibold px-6 py-2 rounded-xs text-[13.5px] transition-colors cursor-pointer"
            >
              Reset
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isGeneratingPdf}
              className="ml-auto inline-flex items-center gap-1.5 text-blue-700 hover:text-blue-900 text-xs font-semibold py-1.5 px-3 border border-blue-200 hover:border-blue-300 bg-blue-50/50 rounded cursor-pointer transition-colors"
              title="Download official $19 CFO Compliance PDF Audit Certificate (100% Free Client-Side)"
            >
              {isGeneratingPdf ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Exporting...</span>
                </>
              ) : pdfSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Audit PDF Exported!</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CFO PDF ($19 Value)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* RIGHT CARD: Estimated SaaS Tax (2027)                          */}
      {/* ============================================================== */}
      <div className="md:col-span-5 border border-[#b4c7e0] rounded-md bg-white shadow-xs overflow-hidden flex flex-col justify-between">
        <div>
          {/* Header Bar */}
          <div className="bg-[#dce7f9] px-4 py-2 border-b border-[#cbd5e1]">
            <h2 className="font-classic-serif font-bold text-[16px] text-[#0f172a] tracking-tight">
              Estimated SaaS Tax (2027)
            </h2>
          </div>

          <div className="p-4 space-y-3.5">
            {/* Top Total Tax Display (Unified for both Mobile & Desktop screenshots) */}
            <div className="px-1 pt-1 pb-1">
              <div className="text-[13px] font-bold text-slate-900 mb-0.5">
                Total Tax
              </div>
              <div className="flex items-center justify-between">
                <div className="text-[34px] sm:text-[36px] font-bold text-slate-950 tracking-tight leading-none">
                  {new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: 'USD',
                    minimumFractionDigits: 2,
                  }).format(taxAmount)}
                </div>
                <div className="bg-[#dce7f9] text-[#1e40af] font-bold text-[13px] sm:text-[14px] px-3 py-1 rounded-md border border-[#bcd3f2]">
                  {(effectiveRate * 100).toFixed(3).replace(/\.?0+$/, '')}%
                </div>
              </div>
            </div>

            {/* Rate Breakdown Section (Styled with header ribbon from screenshots) */}
            <div className="border border-[#cbd5e1] rounded-xs overflow-hidden">
              <div className="bg-[#e2e8f0] px-3 py-1 border-b border-[#cbd5e1] font-bold text-[12.5px] text-slate-900">
                Rate Breakdown
              </div>
              <div className="divide-y divide-[#cbd5e1] text-[12.5px] text-slate-800">
                <div className="flex justify-between items-center px-3 py-1.5 bg-white">
                  <span>
                    {selectedState === 'CA' ? 'CA State Tax' : 'CO State Tax'}
                  </span>
                  <span className="tabular-nums font-medium">
                    {(currentCityRate.stateRate * 100).toFixed(2)}%
                  </span>
                </div>

                <div className="flex justify-between items-center px-3 py-1.5 bg-white">
                  <span>
                    {currentCityRate.city} District
                  </span>
                  <span className="tabular-nums font-medium">
                    {(currentCityRate.districtRate * 100).toFixed(3).replace(/\.?0+$/, '')}%
                  </span>
                </div>

                <div className="flex justify-between items-center px-3 py-1.5 bg-[#dce7f9] font-bold text-slate-950">
                  <span>Total Rate</span>
                  <span className="tabular-nums">
                    {(currentCityRate.totalRate * 100).toFixed(3).replace(/\.?0+$/, '')}%
                  </span>
                </div>
              </div>
            </div>

            {/* Nexus & Liability Section (Styled with header ribbon from screenshots) */}
            <div className="border border-[#cbd5e1] rounded-xs overflow-hidden">
              <div className="bg-[#e2e8f0] px-3 py-1 border-b border-[#cbd5e1] font-bold text-[12.5px] text-slate-900">
                Nexus &amp; Liability
              </div>

              <div className="p-3 bg-white space-y-2 text-[12.5px]">
                {/* Economic Nexus Line */}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">Economic Nexus:</span>
                    {nexusTriggered ? (
                      <span className="inline-block bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5] font-bold text-[10.5px] px-2 py-0.5 rounded-2xs tracking-wide">
                        TRIGGERED
                      </span>
                    ) : (
                      <span className="inline-block bg-[#dcfce7] text-[#166534] border border-[#86efac] font-bold text-[10.5px] px-2 py-0.5 rounded-2xs tracking-wide">
                        UNDER THRESHOLD
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-slate-700 mt-0.5">
                    ${annualSales.toLocaleString('en-US', { minimumFractionDigits: 0 })} {nexusTriggered ? 'exceeds' : 'is below'} {selectedState} ${nexusThreshold.toLocaleString('en-US')} threshold ({nexusPercentage}%).
                  </div>
                </div>

                {/* Liability Line */}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      Liability ({selectedState === 'CA' ? 'CA SB 122' : 'CO HB 26-1223'}):
                    </span>
                    <span className={`inline-block font-bold text-[10.5px] px-2 py-0.5 rounded-2xs tracking-wide border ${liabilityBadgeColor}`}>
                      {liabilityStatus}
                    </span>
                  </div>
                  <div className="text-[12px] text-slate-700 mt-0.5">
                    {liabilityNote}
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">
              <strong>Estimate only (not tax or legal advice):</strong> City-level rates are fixed estimates for selected cities; cities can span multiple county or special-district boundaries, and home-rule or 2027 statutory/regulatory rules depend on address-level sourcing, contract terms, and exemptions. Verify exact rates and eligibility with official state guidance or qualified tax counsel before invoicing or filing.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
