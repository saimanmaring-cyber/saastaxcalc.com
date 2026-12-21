"use client";

import React, { useState } from "react";

export default function CoExemptionTester() {
  const [agreementType, setAgreementType] = useState<
    "unselected" | "clickthrough" | "negotiated"
  >("unselected");
  const [customBuilt, setCustomBuilt] = useState<
    "unselected" | "yes" | "no"
  >("unselected");
  const [signedContract, setSignedContract] = useState<
    "unselected" | "yes" | "no"
  >("unselected");

  let badgeClass = "badge badge-neutral";
  let badgeText = "Select Criteria";
  let verdict =
    "Answer the three contract questions on the left to evaluate whether your Colorado SaaS agreement may qualify for exemption under HB 26-1223.";
  let guidance =
    "Standard click-through Terms of Service for prewritten SaaS are taxable in Colorado starting January 1, 2027.";

  if (customBuilt === "yes") {
    badgeClass = "badge badge-amber";
    badgeText = "Custom Software Needs Review";
    verdict =
      "A custom-software answer alone does not establish an exemption. Review the statutory definition, development facts, agreement, timing, and local tax rules.";
    guidance =
      "Keep the statement of work, specifications, development records, and agreement. Confirm the state and local treatment with current guidance.";
  } else if (agreementType === "negotiated" && signedContract === "yes") {
    badgeClass = "badge badge-amber";
    badgeText = "Potentially Eligible · Review";
    verdict =
      "This agreement pattern may meet part of Colorado HB 26-1223's negotiated-license criteria. The screen does not check individual bargaining, authorized signers, timing before or at access, or every statutory condition.";
    guidance =
      "Keep negotiation records and the signed agreement. Confirm the bargaining, signer, and timing requirements and review each applicable home-rule city's rules.";
  } else if (
    agreementType === "clickthrough" ||
    (agreementType === "negotiated" && signedContract === "no")
  ) {
    badgeClass = "badge badge-red";
    badgeText = "Does Not Meet Screened Criteria";
    verdict =
      "These answers do not meet the criteria screened here for the state negotiated-license exemption. Confirm the product's taxability and any other exemption under current state and local rules.";
    guidance =
      "Review your nexus and registration duties, and check applicable state-administered and home-rule local requirements.";
  }

  return (
    <section
      className="calc-grid"
      aria-label="Colorado Negotiated License Exemption Test"
    >
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">CO Negotiated License Exemption Test</h2>
          <span className="panel-meta">HB 26-1223 (2027)</span>
        </div>
        <div className="panel-body">
          <div className="form-row">
            <span className="form-label">1. Built Exclusively for 1 User?</span>
            <div className="radio-group">
              <label className="radio-pill">
                <input
                  type="radio"
                  name="co-custom"
                  checked={customBuilt === "yes"}
                  onChange={() => setCustomBuilt("yes")}
                />
                <span>Yes (Custom)</span>
              </label>
              <label className="radio-pill">
                <input
                  type="radio"
                  name="co-custom"
                  checked={customBuilt === "no"}
                  onChange={() => setCustomBuilt("no")}
                />
                <span>No (Prewritten SaaS)</span>
              </label>
            </div>
          </div>

          <div className="form-row">
            <span className="form-label">2. License Structure</span>
            <div className="radio-group">
              <label className="radio-pill">
                <input
                  type="radio"
                  name="co-agree"
                  checked={agreementType === "negotiated"}
                  onChange={() => setAgreementType("negotiated")}
                />
                <span>Individually Negotiated</span>
              </label>
              <label className="radio-pill">
                <input
                  type="radio"
                  name="co-agree"
                  checked={agreementType === "clickthrough"}
                  onChange={() => setAgreementType("clickthrough")}
                />
                <span>Click-Through ToS</span>
              </label>
            </div>
          </div>

          <div className="form-row">
            <span className="form-label">3. Signed by Both Parties?</span>
            <div className="radio-group">
              <label className="radio-pill">
                <input
                  type="radio"
                  name="co-signed"
                  checked={signedContract === "yes"}
                  onChange={() => setSignedContract("yes")}
                />
                <span>Yes</span>
              </label>
              <label className="radio-pill">
                <input
                  type="radio"
                  name="co-signed"
                  checked={signedContract === "no"}
                  onChange={() => setSignedContract("no")}
                />
                <span>No</span>
              </label>
            </div>
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setAgreementType("unselected");
                setCustomBuilt("unselected");
                setSignedContract("unselected");
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Exemption Evaluation</h2>
        </div>
        <div className="panel-body">
          <div className="sub-box">
            <div className="sub-box-head">Colorado HB 26-1223 Result</div>
            <div className="nexus-body">
              <div className="nexus-row">
                <strong>Status:</strong>
                <span className={badgeClass}>{badgeText}</span>
                <p className="nexus-desc">{verdict}</p>
              </div>
              <div className="nexus-row">
                <strong>Audit &amp; Documentation Note:</strong>
                <p className="nexus-desc">{guidance}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
