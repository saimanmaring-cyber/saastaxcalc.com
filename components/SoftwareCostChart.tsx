"use client";

import React, { useMemo, useState } from "react";

function fmtUsd(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

function fmtCompact(n: number): string {
  if (n >= 1000000) {
    const m = n / 1000000;
    return `$${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (n >= 1000) {
    const k = Math.round(n / 1000);
    return `$${k}k`;
  }
  return fmtUsd(n);
}

export default function SoftwareCostChart() {
  const [statesStr, setStatesStr] = useState<string>("10");
  const [filingsStr, setFilingsStr] = useState<string>("40");
  const [regsStr, setRegsStr] = useState<string>("2");
  const [revenueStr, setRevenueStr] = useState<string>("2000000");

  const states = Math.max(1, Math.min(50, Number(statesStr) || 1));
  const filings = Math.max(0, Math.min(600, Number(filingsStr) || 0));
  const regs = Math.max(0, Math.min(50, Number(regsStr) || 0));
  const revenue = Math.max(0, Number(revenueStr) || 0);

  const data = useMemo(() => {
    const safeStates = Math.max(1, Math.min(50, states || 1));
    const safeFilings = Math.max(0, Math.min(600, filings || 0));
    const safeRegs = Math.max(0, Math.min(50, regs || 0));
    const safeRev = Math.max(0, revenue || 0);

    const kintsugiFilings = safeFilings * 75;
    const kintsugiRegs = safeRegs * 75;
    const kintsugi = kintsugiFilings + kintsugiRegs;

    const numeralFilings = safeFilings * 75;
    const numeralRegs = safeRegs * 150;
    const numeral = numeralFilings + numeralRegs;

    const avalaraStates = Math.max(safeStates, 3);
    const avalaraBase = avalaraStates * 799;
    const avalaraRegs = safeRegs * 403;
    const avalara = avalaraBase + avalaraRegs;

    const stripeTax = Math.round(safeRev * 0.005);
    const anrok = safeStates * 100 * 12;

    const bars = [
      {
        label: "Kintsugi",
        sub: "",
        domain: "trykintsugi.com",
        cost: kintsugi,
        color: "#2E8B45",
        costLabel: `~${fmtUsd(kintsugi)}/yr`,
        noteText: "$75/filing + registrations",
        inlineNote: `~${fmtUsd(kintsugi)}/yr ($75/filing + registrations)`,
        calcText: `$75 per filing × ${safeFilings} = ${fmtUsd(kintsugiFilings)} + $75 per registration × ${safeRegs} = ${fmtUsd(kintsugiRegs)} → `,
        calcEnd: `${fmtUsd(kintsugi)}/yr.`,
      },
      {
        label: "Numeral",
        sub: "",
        domain: "numeral.com",
        cost: numeral,
        color: "#006BFF",
        costLabel: `~${fmtUsd(numeral)}/yr`,
        noteText: "$75/filing + $150/registration",
        inlineNote: `~${fmtUsd(numeral)}/yr ($75/filing + $150/registration)`,
        calcText: `$75 per filing × ${safeFilings} = ${fmtUsd(numeralFilings)} + $150 per registration × ${safeRegs} = ${fmtUsd(numeralRegs)} → `,
        calcEnd: `${fmtUsd(numeral)}/yr.`,
      },
      {
        label: "Avalara",
        sub: "",
        domain: "avalara.com",
        cost: avalara,
        color: "#114BB8",
        costLabel: `~${fmtUsd(avalara)}/yr`,
        noteText: "$799/state/yr + $403/registration",
        inlineNote: `~${fmtUsd(avalara)}/yr ($799/state/yr + $403/registration)`,
        calcText: `$799 per state per year × ${avalaraStates}${safeStates < 3 ? " (3-state min)" : ""} = ${fmtUsd(avalaraBase)} + $403 per registration × ${safeRegs} = ${fmtUsd(avalaraRegs)} → `,
        calcEnd: `${fmtUsd(avalara)}/yr.`,
      },
      {
        label: "Stripe Tax",
        sub: "(Basic)",
        domain: "stripe.com",
        cost: stripeTax,
        color: "#EA580C",
        costLabel: `~${fmtUsd(stripeTax)}/yr`,
        noteText: `0.5% of ${fmtCompact(safeRev)} volume, calc. only`,
        inlineNote: `~${fmtUsd(stripeTax)}/yr (0.5% of ${fmtCompact(safeRev)} volume, calc. only)`,
        calcText: `0.5% × ${fmtUsd(safeRev)} = ${fmtUsd(stripeTax)}/yr (calculation & collection only, filing not included).`,
        calcEnd: "",
      },
      {
        label: "Anrok",
        sub: "(Starter)",
        domain: "anrok.com",
        cost: anrok,
        color: "#0A2E52",
        costLabel: `${fmtUsd(anrok)}/yr`,
        noteText: `$100/market/mo × ${safeStates} markets`,
        inlineNote: `${fmtUsd(anrok)}/yr ($100/market/mo × ${safeStates} markets)`,
        calcText: `$100 per market per month × ${safeStates} × 12 = ${fmtUsd(anrok)}/yr (includes filing & remittance).`,
        calcEnd: "",
      },
    ];

    const rawMax = Math.max(...bars.map((b) => b.cost), 12000);
    const step = rawMax <= 12000 ? 2000 : Math.ceil(rawMax / 6 / 1000) * 1000;
    const axisMax = step * 6;
    const ticks = [0, step, step * 2, step * 3, step * 4, step * 5, axisMax];

    return { safeStates, safeFilings, safeRegs, safeRev, bars, axisMax, ticks };
  }, [states, filings, regs, revenue]);

  const inputStyle: React.CSSProperties = {
    width: "52px",
    height: "23px",
    padding: "0 5px",
    border: "1px solid #B5C7DF",
    borderRadius: "4px",
    background: "#FFFFFF",
    fontSize: "12.5px",
    fontWeight: 700,
    color: "#0B224D",
    textAlign: "center",
  };

  return (
    <div style={{ margin: "14px 0 18px" }}>
      {/* Main Chart Card */}
      <div className="sc-chart-card">
        <div className="sc-chart-title">
          Year-1 Total Cost Comparison (2027 SaaS Tax Software)
        </div>
        <div className="sc-chart-sub">
          {data.safeStates} Registered States (US) &middot; {data.safeFilings}{" "}
          Quarterly Filings &middot; {data.safeRegs} New Registrations &middot;{" "}
          {fmtCompact(data.safeRev)} B2B Taxable Volume
        </div>

        {/* Chart Body */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="sc-chart-plot">
            {/* Desktop Vertical Gridlines */}
            <div aria-hidden="true" className="sc-chart-grid">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: `${(idx / 6) * 100}%`,
                    borderLeft: "1px dashed #CBD5E1",
                  }}
                />
              ))}
            </div>

            {/* Horizontal Bars */}
            <div className="sc-chart-bars">
              {data.bars.map((bar) => {
                const widthPct = Math.min(100, Math.max(4, (bar.cost / data.axisMax) * 100));
                const showInsideRight = widthPct > 76;
                return (
                  <div key={bar.label} className="sc-chart-row">
                    {/* Y-Axis Label + Official Website Logo */}
                    <div className="sc-chart-ylabel">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${bar.color || "#0f2b63"}"/><text x="12" y="16" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#ffffff">${(bar.label || "S").slice(0, 1).toUpperCase()}</text></svg>`)}`}
                          alt={`${bar.label} logo`}
                          width={18}
                          height={18}
                          loading="lazy"
                          decoding="async"
                          style={{
                            width: "18px",
                            height: "18px",
                            borderRadius: "4px",
                            flexShrink: 0,
                            objectFit: "contain",
                            background: "#FFFFFF",
                          }}
                        />
                        <span>
                          <span>{bar.label}</span>
                          {bar.sub && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "11px",
                                fontWeight: 500,
                                color: "#334155",
                              }}
                            >
                              {bar.sub}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="sc-chart-mobile-cost">{bar.costLabel}</span>
                    </div>

                    {/* Bar Track */}
                    <div className="sc-chart-track">
                      <div
                        className="sc-chart-bar"
                        style={{
                          width: `${widthPct}%`,
                          background: bar.color,
                          paddingRight: showInsideRight ? "8px" : "0",
                        }}
                      >
                        {showInsideRight && (
                          <span
                            className="sc-chart-bar-inside-text"
                            style={{
                              fontSize: "11.5px",
                              fontWeight: 700,
                              color: "#FFFFFF",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {bar.inlineNote}
                          </span>
                        )}
                      </div>
                      {!showInsideRight && (
                        <span className="sc-chart-inline-note">
                          <strong>{bar.costLabel}</strong> ({bar.noteText})
                        </span>
                      )}
                    </div>

                    {/* Mobile Wrapped Formula Note */}
                    <div className="sc-chart-mobile-note">{bar.noteText}</div>
                  </div>
                );
              })}
            </div>

            {/* Desktop X-Axis Ticks */}
            <div className="sc-chart-ticks">
              {data.ticks.map((t) => (
                <span key={t}>{fmtUsd(t)}</span>
              ))}
            </div>
          </div>

          <div
            style={{
              textAlign: "center",
              fontSize: "11.5px",
              color: "#334155",
              marginTop: "2px",
            }}
          >
            Source: Vendor pricing pages (Nov 2026) &middot; Estimated Year-1 costs for a US SaaS
            (illustrative only)
          </div>
        </div>
      </div>

      {/* Bottom 2-Column (Desktop) / 1-Column (Mobile) Assumptions + Breakdown */}
      <div className="sc-chart-bottom">
        {/* Left: Editable Assumptions Card */}
        <div
          style={{
            background: "#F1F6FC",
            border: "1px solid #D5E2F2",
            borderRadius: "10px",
            padding: "12px 14px",
          }}
        >
          <div
            style={{
              fontFamily: "var(--font-serif), Georgia, serif",
              fontSize: "15.5px",
              fontWeight: 700,
              color: "#0B224D",
              marginBottom: "8px",
            }}
          >
            Assumptions (Year-1)
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              fontSize: "12.5px",
              color: "#0F172A",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ width: "16px", textAlign: "center" }}>
                📍
              </span>
              <input
                type="number"
                min={1}
                max={50}
                value={statesStr}
                aria-label="Registered US states"
                onChange={(e) => {
                  const raw = e.target.value;
                  setStatesStr(raw);
                  if (raw !== "") {
                    const v = Math.max(1, Math.min(50, Number(raw) || 1));
                    setFilingsStr(String(v * 4));
                  }
                }}
                onBlur={() => {
                  const v = Math.max(1, Math.min(50, Number(statesStr) || 1));
                  setStatesStr(String(v));
                  if (statesStr === "") setFilingsStr(String(v * 4));
                }}
                style={inputStyle}
              />
              <span>registered US states (e.g., CA, CO, NY, TX)</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ width: "16px", textAlign: "center" }}>
                📄
              </span>
              <input
                type="number"
                min={0}
                max={600}
                value={filingsStr}
                aria-label="Quarterly returns per year"
                onChange={(e) => setFilingsStr(e.target.value)}
                onBlur={() => setFilingsStr(String(Math.max(0, Math.min(600, Number(filingsStr) || 0))))}
                style={inputStyle}
              />
              <span>quarterly returns ({data.safeStates} states &times; 4 quarters)</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ width: "16px", textAlign: "center" }}>
                ＋
              </span>
              <input
                type="number"
                min={0}
                max={50}
                value={regsStr}
                aria-label="New state registrations"
                onChange={(e) => setRegsStr(e.target.value)}
                onBlur={() => setRegsStr(String(Math.max(0, Math.min(50, Number(regsStr) || 0))))}
                style={inputStyle}
              />
              <span>new state registrations</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ width: "16px", textAlign: "center" }}>
                💲
              </span>
              <input
                type="number"
                min={0}
                step={100000}
                value={revenueStr}
                aria-label="B2B taxable transaction volume"
                onChange={(e) => setRevenueStr(e.target.value)}
                onBlur={() => setRevenueStr(String(Math.max(0, Number(revenueStr) || 0)))}
                style={{ ...inputStyle, width: "92px" }}
              />
              <span>B2B taxable transaction volume</span>
            </label>
          </div>
        </div>

        {/* Right: Live Calculation Breakdown */}
        <div className="sc-chart-calc">
          <div
            style={{
              fontFamily: "var(--font-serif), Georgia, serif",
              fontSize: "15.5px",
              fontWeight: 700,
              color: "#0B224D",
              marginBottom: "8px",
            }}
          >
            How the Costs Are Calculated
          </div>
          <ul
            style={{
              margin: 0,
              paddingLeft: "16px",
              fontSize: "12.5px",
              lineHeight: 1.55,
              color: "#0F172A",
            }}
          >
            {data.bars.map((bar) => (
              <li key={bar.label} style={{ marginBottom: "4px" }}>
                <strong>
                  {bar.label}
                  {bar.sub ? ` ${bar.sub}` : ""}:
                </strong>{" "}
                {bar.calcText}
                {bar.calcEnd && <strong>{bar.calcEnd}</strong>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bottom Rounded Note Bar */}
      <div
        style={{
          marginTop: "10px",
          padding: "8px 14px",
          background: "#EEF4FB",
          borderRadius: "8px",
          textAlign: "center",
          fontSize: "12px",
          color: "#1E293B",
        }}
      >
        <strong>Note:</strong> Pricing is based on vendor plans published as of Nov 2026. Actual
        costs may vary by plan, usage, state count, and future price changes.
      </div>
    </div>
  );
}
