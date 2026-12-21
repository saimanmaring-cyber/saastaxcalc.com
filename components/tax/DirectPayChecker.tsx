"use client";

import React, { useState } from "react";
import { CA_DIRECT_PAY_THRESHOLD, formatCurrency } from "@/lib/tax/taxData";

export default function DirectPayChecker() {
  const [buyerReceiptsStr, setBuyerReceiptsStr] = useState<string>("");
  const [hasCertificate, setHasCertificate] = useState<
    "yes" | "no" | "unknown"
  >("unknown");
  const [isCaSourced, setIsCaSourced] = useState<boolean>(true);
  const [isInsurer, setIsInsurer] = useState<boolean>(false);

  const cleaned = buyerReceiptsStr.replace(/[^0-9.]/g, "");
  const receipts = cleaned ? parseFloat(cleaned) : null;
  const validReceipts =
    receipts !== null && Number.isFinite(receipts) && receipts >= 0
      ? receipts
      : null;

  let badgeClass = "badge badge-neutral";
  let badgeText = "Enter Contract Value";
  let verdict =
    "Enter projected qualifying 2027 California digital-product receipts between one retailer and purchaser. This is a threshold screen, not a liability determination.";
  let actionStep =
    "Track calendar-year receipts for each retailer-purchaser pair and confirm sourcing and product treatment with current CDTFA guidance.";

  if (!isCaSourced) {
    badgeClass = "badge badge-neutral";
    badgeText = "Outside CA Scope";
    verdict =
      "Receipts for use outside California may receive different tax treatment. This selection alone does not establish sourcing or an exemption.";
    actionStep =
      "Review the applicable sourcing rules and retain records supporting where the product is used.";
  } else if (isInsurer) {
    badgeClass = "badge badge-amber";
    badgeText = "Insurer Treatment Needs Review";
    verdict =
      "Insurer transactions have special treatment under California rules. Do not rely on this threshold screen to determine who reports or remits tax; review the current regulation and transaction facts.";
    actionStep =
      "Confirm the insurer-specific rule and any supporting documents with current CDTFA guidance or qualified tax counsel before changing invoice tax treatment.";
  } else if (validReceipts !== null) {
    if (validReceipts > CA_DIRECT_PAY_THRESHOLD) {
      badgeClass = "badge badge-amber";
      badgeText = "Review Direct-Pay Eligibility";
      verdict = `${formatCurrency(validReceipts).replace(".00", "")} is above $5,000,000. Confirm this is the qualifying calendar-year total for this retailer-purchaser pair and review the applicable permit, certificate, waiver, sourcing, and insurer rules before changing tax treatment.`;
      actionStep =
        hasCertificate === "yes"
          ? "Verify that the purchaser-issued certificate applies to this sale, and review any waiver, permit, insurer, or other special rule before changing an invoice. A threshold result alone is not enough."
          : "Ask the purchaser for the required certificate and check any separate permit requirements. Do not remove tax based on the threshold amount alone.";
    } else {
      badgeClass = "badge badge-neutral";
      badgeText = "Below Entered Threshold";
      const remaining = CA_DIRECT_PAY_THRESHOLD - validReceipts;
      verdict = `${formatCurrency(validReceipts).replace(".00", "")} is at or below the entered $5,000,000 threshold (${formatCurrency(remaining).replace(".00", "")} below it). This does not determine taxability or collection responsibility.`;
      actionStep =
        "Check the seller's applicable nexus, product, sourcing, and exemption facts. This screen does not determine collection responsibility.";
    }
  }

  return (
    <section className="calc-grid" aria-label="SB 122 $5M Direct-Pay Checker">
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">SB 122 — $5M Direct-Pay Checker</h2>
          <span className="panel-meta">CDTFA 2027 Rule</span>
        </div>
        <div className="panel-body">
          <div className="form-row">
            <label htmlFor="dp-receipts" className="form-label">
              Qualifying 2027 Digital-Product Sales to One Purchaser from This Retailer
            </label>
            <input
              id="dp-receipts"
              type="text"
              inputMode="decimal"
              className="field-input"
              placeholder="e.g. 5,500,000"
              value={buyerReceiptsStr}
              onChange={(e) => setBuyerReceiptsStr(e.target.value)}
            />
          </div>

          <div className="form-row">
            <span className="form-label">Deployed in California?</span>
            <div className="radio-group">
              <label className="radio-pill">
                <input
                  type="radio"
                  name="dp-ca"
                  checked={isCaSourced}
                  onChange={() => setIsCaSourced(true)}
                />
                <span>Yes (CA users / seats)</span>
              </label>
              <label className="radio-pill">
                <input
                  type="radio"
                  name="dp-ca"
                  checked={!isCaSourced}
                  onChange={() => setIsCaSourced(false)}
                />
                <span>No (Solely outside CA)</span>
              </label>
            </div>
          </div>

          <div className="form-row">
            <span className="form-label">Is the Buyer an Insurance Company?</span>
            <div className="radio-group">
              <label className="radio-pill">
                <input
                  type="radio"
                  name="dp-insurer"
                  checked={!isInsurer}
                  onChange={() => setIsInsurer(false)}
                />
                <span>No (Standard Enterprise)</span>
              </label>
              <label className="radio-pill">
                <input
                  type="radio"
                  name="dp-insurer"
                  checked={isInsurer}
                  onChange={() => setIsInsurer(true)}
                />
                <span>Yes (insurer — special rules)</span>
              </label>
            </div>
          </div>

          <div className="form-row">
            <label htmlFor="dp-permit" className="form-label">
              Purchaser-Issued Use Tax Direct Payment Exemption Certificate Received?
            </label>
            <select
              id="dp-permit"
              className="field-select"
              value={hasCertificate}
              onChange={(e) =>
                setHasCertificate(
                  e.target.value as "yes" | "no" | "unknown"
                )
              }
            >
              <option value="unknown">Not Confirmed Yet</option>
              <option value="yes">Yes — purchaser certificate received</option>
              <option value="no">No — certificate not received</option>
            </select>
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setBuyerReceiptsStr("");
                setHasCertificate("unknown");
                setIsCaSourced(true);
                setIsInsurer(false);
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Direct-Pay Determination</h2>
        </div>
        <div className="panel-body">
          <div className="sub-box">
            <div className="sub-box-head">SB 122 Liability Status</div>
            <div className="nexus-body">
              <div className="nexus-row">
                <strong>Result:</strong>
                <span className={badgeClass}>{badgeText}</span>
                <p className="nexus-desc">{verdict}</p>
              </div>
              <div className="nexus-row">
                <strong>Recommended Compliance Action:</strong>
                <p className="nexus-desc">{actionStep}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
