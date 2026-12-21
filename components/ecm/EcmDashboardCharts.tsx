"use client";

import React, { useMemo, useState } from "react";
import type { EcmCustomer } from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";

interface ActivityTrendProps {
  customers: EcmCustomer[];
  monthsCount?: number;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function smoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  let d = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

export function CertificateActivityChart({ customers, monthsCount = 12 }: ActivityTrendProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [focusSeries, setFocusSeries] = useState<"valid" | "expired" | "pending" | null>(null);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;

  const series = useMemo(() => {
    const now = new Date();
    const pts: { label: string; fullLabel: string; valid: number; pending: number; expired: number; total: number }[] = [];

    for (let i = monthsCount - 1; i >= 0; i--) {
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
      const label = MONTH_NAMES[endOfMonth.getMonth()];
      const fullLabel = `${label} ${endOfMonth.getFullYear()}`;
      let valid = 0;
      let pending = 0;
      let expired = 0;

      for (const c of customers) {
        const created = new Date(c.createdAt || c.certificate?.uploadedAt || now.toISOString());
        if (created > endOfMonth) continue;

        const st = computeLiveCustomerStatus(c);
        const expDate = c.certificate?.expirationDate ? new Date(c.certificate.expirationDate) : null;

        if (expDate && expDate < endOfMonth) {
          expired++;
        } else if (st === "valid" || st === "expiring_soon") {
          valid++;
        } else if (st === "pending_review" || st === "missing" || st === "needs_fix") {
          pending++;
        } else if (st === "expired") {
          expired++;
        }
      }
      pts.push({ label, fullLabel, valid, pending, expired, total: valid + pending + expired });
    }
    return pts;
  }, [customers, monthsCount]);

  const W = 440;
  const H = 188;
  const padL = 32;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(5, ...series.map((p) => Math.max(p.valid, p.pending, p.expired)));
  const niceStep =
    rawMax <= 10 ? 2 : rawMax <= 25 ? 5 : rawMax <= 60 ? 15 : rawMax <= 150 ? 25 : Math.ceil(rawMax / 6 / 10) * 10;
  const maxY = Math.ceil(rawMax / niceStep) * niceStep;
  const yTicks: number[] = [];
  for (let v = 0; v <= maxY; v += niceStep) yTicks.push(v);

  const xAt = (idx: number) =>
    series.length <= 1 ? padL : padL + (idx / (series.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (val / (maxY || 1)) * plotH;

  const validPts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.valid) }));
  const pendingPts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.pending) }));
  const expiredPts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.expired) }));

  const validCurve = smoothPath(validPts);
  const pendingCurve = smoothPath(pendingPts);
  const expiredCurve = smoothPath(expiredPts);

  const areaFrom = (curve: string, pts: { x: number; y: number }[]) =>
    pts.length === 0
      ? ""
      : `${curve} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const activePoint = activeIdx !== null ? series[activeIdx] : null;
  const activeX = activeIdx !== null ? xAt(activeIdx) : 0;
  const flipLeft = activeIdx !== null && activeIdx > series.length * 0.58;
  const leftPct = activeIdx !== null ? (activeX / W) * 100 : 0;

  const colW = series.length > 1 ? plotW / (series.length - 1) : plotW;

  const opacityFor = (key: "valid" | "expired" | "pending") =>
    focusSeries && focusSeries !== key ? 0.22 : 1;

  return (
    <div
      style={{ width: "100%", position: "relative" }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setHoveredIdx(null);
          setPinnedIdx(null);
        }
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          fontSize: "11px",
          fontWeight: 600,
          color: "#334155",
          marginBottom: "4px",
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: "10.5px", color: "#64748b", fontWeight: 500 }}>
          {activePoint ? `${activePoint.fullLabel} — ${activePoint.total} tracked` : "Hover or tap any month for details"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {(
            [
              { key: "valid", label: "Valid", color: "#1e6b45" },
              { key: "expired", label: "Expired", color: "#c96b4b" },
              { key: "pending", label: "Pending", color: "#8b998c" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onMouseEnter={() => setFocusSeries(item.key)}
              onMouseLeave={() => setFocusSeries(null)}
              onFocus={() => setFocusSeries(item.key)}
              onBlur={() => setFocusSeries(null)}
              onClick={() => setFocusSeries((prev) => (prev === item.key ? null : item.key))}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: focusSeries === item.key ? "#eef2e4" : "transparent",
                border: focusSeries === item.key ? "1px solid #cbd3bf" : "1px solid transparent",
                borderRadius: "3px",
                padding: "1px 5px",
                cursor: "pointer",
                fontSize: "11px",
                fontWeight: 600,
                color: "#334155",
                opacity: opacityFor(item.key),
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  border: `2px solid ${item.color}`,
                  display: "inline-block",
                }}
              />
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ position: "relative" }} onMouseLeave={() => setHoveredIdx(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}>
          <defs>
            <linearGradient id="ecmValidFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e6b45" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#1e6b45" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="ecmPendingFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b998c" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#8b998c" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="ecmExpiredFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c96b4b" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#c96b4b" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((v) => {
            const y = yAt(v);
            return (
              <g key={v}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#dfe4d6" strokeWidth="1" />
                <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#667367" fontWeight="600">
                  {v}
                </text>
              </g>
            );
          })}

          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#cbd3bf" strokeWidth="1" />
          <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#cbd3bf" strokeWidth="1" />

          {/* Active vertical crosshair */}
          {activeIdx !== null && (
            <line
              x1={activeX}
              y1={padT}
              x2={activeX}
              y2={padT + plotH}
              stroke="#1e6b45"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.7"
            />
          )}

          <path d={areaFrom(validCurve, validPts)} fill="url(#ecmValidFill)" opacity={opacityFor("valid")} />
          <path d={areaFrom(pendingCurve, pendingPts)} fill="url(#ecmPendingFill)" opacity={opacityFor("pending")} />
          <path d={areaFrom(expiredCurve, expiredPts)} fill="url(#ecmExpiredFill)" opacity={opacityFor("expired")} />

          <path d={pendingCurve} fill="none" stroke="#8b998c" strokeWidth="1.7" opacity={opacityFor("pending")} />
          {pendingPts.map((pt, idx) => {
            const isAct = activeIdx === idx;
            return (
              <circle
                key={`p-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={isAct ? 4.4 : 2.4}
                fill={isAct ? "#667367" : "#fafbf7"}
                stroke={isAct ? "#fafbf7" : "#8b998c"}
                strokeWidth={isAct ? 1.8 : 1.4}
                opacity={opacityFor("pending")}
              />
            );
          })}

          <path d={expiredCurve} fill="none" stroke="#c96b4b" strokeWidth="1.7" opacity={opacityFor("expired")} />
          {expiredPts.map((pt, idx) => {
            const isAct = activeIdx === idx;
            return (
              <circle
                key={`e-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={isAct ? 4.4 : 2.4}
                fill={isAct ? "#c96b4b" : "#fafbf7"}
                stroke={isAct ? "#fafbf7" : "#c96b4b"}
                strokeWidth={isAct ? 1.8 : 1.4}
                opacity={opacityFor("expired")}
              />
            );
          })}

          <path d={validCurve} fill="none" stroke="#1e6b45" strokeWidth="2.1" opacity={opacityFor("valid")} />
          {validPts.map((pt, idx) => {
            const isAct = activeIdx === idx;
            return (
              <g key={`v-${idx}`} opacity={opacityFor("valid")}>
                {isAct && <circle cx={pt.x} cy={pt.y} r="7.5" fill="#1e6b45" opacity="0.18" />}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isAct ? 4.8 : 2.8}
                  fill={isAct ? "#1e6b45" : "#fafbf7"}
                  stroke={isAct ? "#fafbf7" : "#1e6b45"}
                  strokeWidth={isAct ? 1.8 : 1.7}
                />
              </g>
            );
          })}

          {series.map((p, idx) => {
            const isAct = activeIdx === idx;
            return (
              <text
                key={`x-${idx}`}
                x={xAt(idx)}
                y={H - 7}
                textAnchor="middle"
                fontSize="9.5"
                fill={isAct ? "#091d42" : "#334155"}
                fontWeight={isAct ? "800" : "600"}
              >
                {p.label}
              </text>
            );
          })}

          {/* Full-height invisible hit columns for effortless hover, touch/tap, and keyboard focus */}
          {series.map((p, idx) => {
            const cx = xAt(idx);
            const rx = Math.max(padL, cx - colW / 2);
            const rw = Math.min(W - padR - rx, colW);
            return (
              <rect
                key={`hit-${idx}`}
                x={rx}
                y={padT}
                width={Math.max(14, rw)}
                height={plotH + 18}
                fill="transparent"
                style={{ cursor: "pointer", outline: "none" }}
                tabIndex={0}
                role="button"
                aria-label={`${p.fullLabel}: ${p.valid} valid, ${p.pending} pending, ${p.expired} expired`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() => setPinnedIdx((prev) => (prev === idx ? null : idx))}
              />
            );
          })}
        </svg>

        {/* Smart-positioned floating 2D tooltip */}
        {activePoint && activeIdx !== null && (
          <div
            role="tooltip"
            style={{
              position: "absolute",
              top: "8px",
              left: flipLeft ? undefined : `min(calc(${leftPct.toFixed(1)}% + 10px), calc(100% - 148px))`,
              right: flipLeft ? `min(calc(${(100 - leftPct).toFixed(1)}% + 10px), calc(100% - 148px))` : undefined,
              minWidth: "136px",
              background: "#17231d",
              color: "#f3f5ec",
              border: "1px solid #35473c",
              borderRadius: "6px",
              boxShadow: "0 4px 12px rgba(11, 20, 28, 0.28)",
              padding: "7px 9px",
              fontSize: "11px",
              pointerEvents: "none",
              zIndex: 20,
            }}
          >
            <div
              style={{
                fontWeight: 700,
                borderBottom: "1px solid rgba(194,204,192,0.28)",
                paddingBottom: "3px",
                marginBottom: "4px",
                display: "flex",
                justifyContent: "space-between",
                gap: "8px",
              }}
            >
              <span>{activePoint.fullLabel}</span>
              <span style={{ color: "#76c893" }}>{activePoint.total} total</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#76c893" }}>● Valid</span>
                <strong>{activePoint.valid}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#c2ccc0" }}>● Pending</span>
                <strong>{activePoint.pending}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#e99375" }}>● Expired</span>
                <strong>{activePoint.expired}</strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface StatusDonutProps {
  total: number;
  valid: number;
  expired: number;
  pending: number;
  invalid: number;
}

export function CertificateStatusDonut({ total, valid, expired, pending, invalid }: StatusDonutProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);

  const activeKey = hoveredKey ?? pinnedKey;

  const safeTotal = total || 1;
  const segments = [
    { label: "Valid", count: valid, color: "#1e6b45", note: "Approved & active" },
    { label: "Expired", count: expired, color: "#8b998c", note: "Past expiration date" },
    { label: "Pending", count: pending, color: "#e9c46a", note: "Awaiting your review" },
    { label: "Invalid", count: invalid, color: "#c96b4b", note: "Missing or needs fix" },
  ];

  const activeSeg = segments.find((s) => s.label === activeKey) || null;
  const activePct = activeSeg && total > 0 ? ((activeSeg.count / total) * 100).toFixed(1) : "0.0";

  const r = 46;
  const cx = 62;
  const cy = 62;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        height: "100%",
        position: "relative",
      }}
      onMouseLeave={() => setHoveredKey(null)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setHoveredKey(null);
          setPinnedKey(null);
        }
      }}
    >
      <div style={{ position: "relative", flexShrink: 0 }}>
        <svg viewBox="0 0 124 124" style={{ width: "136px", height: "136px", display: "block" }}>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth="20" />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count <= 0) return null;
              const frac = seg.count / safeTotal;
              const dash = Math.max(0, frac * circ - 1.5);
              const dashArray = `${dash} ${circ}`;
              const dashOffset = -offset;
              offset += frac * circ;
              const isAct = activeKey === seg.label;
              const dimmed = activeKey !== null && !isAct;
              return (
                <circle
                  key={seg.label}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isAct ? "23" : "20"}
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  opacity={dimmed ? 0.35 : 1}
                  style={{ cursor: "pointer", transition: "stroke-width 0.14s ease, opacity 0.14s ease", outline: "none" }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${seg.label}: ${seg.count} (${((seg.count / total) * 100).toFixed(1)}%)`}
                  onMouseEnter={() => setHoveredKey(seg.label)}
                  onFocus={() => setHoveredKey(seg.label)}
                  onBlur={() => setHoveredKey(null)}
                  onClick={() => setPinnedKey((prev) => (prev === seg.label ? null : seg.label))}
                />
              );
            })}
          <text x={cx} y={cy - 3} textAnchor="middle" fontSize="19" fontWeight="800" fill="#111a16">
            {activeSeg ? activeSeg.count : total}
          </text>
          <text x={cx} y={cy + 11} textAnchor="middle" fontSize="10" fontWeight="700" fill={activeSeg ? activeSeg.color : "#475569"}>
            {activeSeg ? activeSeg.label : "Total"}
          </text>
          {activeSeg && (
            <text x={cx} y={cy + 22} textAnchor="middle" fontSize="9" fontWeight="600" fill="#64748b">
              {activePct}%
            </text>
          )}
        </svg>

        {activeSeg && (
          <div
            role="tooltip"
            style={{
              position: "absolute",
              left: "50%",
              bottom: "-6px",
              transform: "translate(-50%, 100%)",
              background: "#091d42",
              color: "#ffffff",
              border: "1px solid #3b82f6",
              borderRadius: "4px",
              padding: "4px 8px",
              fontSize: "10.5px",
              whiteSpace: "nowrap",
              boxShadow: "0 4px 10px rgba(9, 29, 66, 0.25)",
              pointerEvents: "none",
              zIndex: 20,
            }}
          >
            <strong>{activeSeg.label}:</strong> {activeSeg.count} ({activePct}%) · {activeSeg.note}
          </div>
        )}
      </div>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "4px", minWidth: "120px" }}>
        {segments.map((seg) => {
          const pct = total > 0 ? ((seg.count / total) * 100).toFixed(1) : "0.0";
          const isAct = activeKey === seg.label;
          return (
            <button
              key={seg.label}
              type="button"
              onMouseEnter={() => setHoveredKey(seg.label)}
              onFocus={() => setHoveredKey(seg.label)}
              onBlur={() => setHoveredKey(null)}
              onClick={() => setPinnedKey((prev) => (prev === seg.label ? null : seg.label))}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: "12px",
                gap: "8px",
                padding: "4px 6px",
                borderRadius: "4px",
                border: isAct ? "1px solid #9ab0ce" : "1px solid transparent",
                background: isAct ? "#eef4fc" : "transparent",
                cursor: "pointer",
                width: "100%",
                textAlign: "left",
                opacity: activeKey && !isAct ? 0.55 : 1,
                transition: "background 0.12s ease, opacity 0.12s ease",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#334155", fontWeight: 600 }}>
                <span style={{ width: 9, height: 9, borderRadius: "2px", background: seg.color, flexShrink: 0 }} />
                {seg.label}
              </span>
              <span style={{ color: "#111a16", fontWeight: 700, whiteSpace: "nowrap" }}>
                {seg.count} <span style={{ color: "#64748b", fontWeight: 500 }}>({pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
