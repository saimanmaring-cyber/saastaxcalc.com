"use client";

import React, { useState } from "react";
import usStatesMapRaw from "@/data/us_states_map.json";

export interface EcmStateHoverInfo {
  code: string;
  name: string;
  inNexus: boolean;
  noTax?: boolean;
  total: number;
  valid: number;
  expiring: number;
  pending: number;
  risk: number;
  compliancePct: number;
}

interface EcmUsStatesMapProps {
  activeStates: Set<string>;
  selectedState: string | null;
  onSelectState: (code: string) => void;
  getTooltip?: (code: string) => string;
  getStateColor?: (code: string, isSelected: boolean) => string;
  getStateInfo?: (code: string) => EcmStateHoverInfo;
}

interface StateShape {
  code: string;
  name: string;
  d: string;
  lx: number;
  ly: number;
}

// Official U.S. Census Bureau Albers Equal-Area Conic projection (975 x 610)
const US_STATE_SHAPES: StateShape[] = usStatesMapRaw as StateShape[];
const SMALL_LABEL_STATES = new Set(["CT", "DE", "DC", "MD", "MA", "NH", "NJ", "RI", "VT", "HI"]);

export function EcmUsStatesMap({
  activeStates,
  selectedState,
  onSelectState,
  getTooltip,
  getStateColor,
  getStateInfo,
}: EcmUsStatesMapProps) {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState<{ xPct: number; yPct: number }>({ xPct: 50, yPct: 50 });

  const hoveredInfo = hoveredCode && getStateInfo ? getStateInfo(hoveredCode) : null;
  const hoveredFallback = hoveredCode && getTooltip ? getTooltip(hoveredCode) : hoveredCode;

  const updateCursorFromEvent = (e: React.MouseEvent<SVGElement>) => {
    const svg = e.currentTarget.closest("svg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    setCursorPos({ xPct, yPct });
  };

  const placeLeft = cursorPos.xPct > 58;
  const placeAbove = cursorPos.yPct > 55;

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <svg
        viewBox="0 0 975 610"
        className="ecm2-us-svg-map"
        role="group"
        aria-label="Interactive United States Nexus Exposure Map"
        onMouseLeave={() => setHoveredCode(null)}
      >
        <defs>
          <pattern
            id="usStatesTopoPattern"
            width="210"
            height="210"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M-20 35 C 35 12, 92 62, 152 38 S 205 22, 235 45"
              fill="none"
              stroke="rgba(116, 130, 114, 0.34)"
              strokeWidth="1.05"
            />
            <path
              d="M-20 75 C 40 52, 98 102, 158 78 S 208 62, 235 85"
              fill="none"
              stroke="rgba(116, 130, 114, 0.28)"
              strokeWidth="0.95"
            />
            <path
              d="M-20 120 C 48 96, 104 146, 162 122 S 210 106, 235 130"
              fill="none"
              stroke="rgba(116, 130, 114, 0.34)"
              strokeWidth="1.05"
            />
            <path
              d="M-20 165 C 52 140, 108 190, 168 166 S 212 150, 235 174"
              fill="none"
              stroke="rgba(116, 130, 114, 0.28)"
              strokeWidth="0.95"
            />
            <ellipse
              cx="108"
              cy="98"
              rx="42"
              ry="24"
              fill="none"
              stroke="rgba(116, 130, 114, 0.24)"
              strokeWidth="0.9"
            />
          </pattern>
        </defs>
        {US_STATE_SHAPES.map((st) => {
          const isActive = activeStates.has(st.code);
          const isSelected = selectedState === st.code;
          const isHovered = hoveredCode === st.code;
          const fill = getStateColor
            ? getStateColor(st.code, isSelected)
            : isSelected
            ? "#17231d"
            : isActive
            ? "#4e7a5b"
            : "#eef0e8";
          const label = getTooltip ? getTooltip(st.code) : `${st.name} (${st.code})`;

          return (
            <path
              key={st.code}
              d={st.d}
              fill={fill}
              stroke={isSelected || isHovered ? "#17231d" : "#aeb7a6"}
              strokeWidth={isSelected ? "2.4" : isHovered ? "2" : "1.05"}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{
                cursor: "pointer",
                transition: "fill 140ms ease, stroke 120ms ease, opacity 120ms ease",
                opacity: hoveredCode && !isHovered && !isSelected ? 0.88 : 1,
              }}
              className="ecm2-us-svg-state"
              role="button"
              tabIndex={0}
              aria-label={label}
              aria-pressed={isSelected}
              onMouseEnter={(e) => {
                setHoveredCode(st.code);
                updateCursorFromEvent(e);
              }}
              onMouseMove={updateCursorFromEvent}
              onFocus={() => setHoveredCode(st.code)}
              onBlur={() => setHoveredCode((prev) => (prev === st.code ? null : prev))}
              onClick={() => onSelectState(st.code)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectState(st.code);
                }
              }}
            />
          );
        })}

        {/* Topographic contour overlay inside every state */}
        <g style={{ pointerEvents: "none" }}>
          {US_STATE_SHAPES.map((st) => (
            <path
              key={`${st.code}-topo`}
              d={st.d}
              fill="url(#usStatesTopoPattern)"
            />
          ))}
        </g>

        {/* Crisp state code labels for active, selected, or hovered states */}
        {US_STATE_SHAPES.map((st) => {
          const isActive = activeStates.has(st.code);
          const isSelected = selectedState === st.code;
          const isHovered = hoveredCode === st.code;
          if (!isActive && !isSelected && !isHovered) return null;
          const isSmall = SMALL_LABEL_STATES.has(st.code);
          return (
            <text
              key={`lbl-${st.code}`}
              x={st.lx}
              y={st.ly}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isActive || isSelected ? "#fcfcf9" : "#17231d"}
              fontSize={isSmall ? "10.5" : "13"}
              fontWeight="800"
              style={{
                pointerEvents: "none",
                userSelect: "none",
                textShadow: isActive || isSelected ? "0 1px 2px rgba(17,26,22,0.45)" : "none",
              }}
            >
              {st.code}
            </text>
          );
        })}
      </svg>

      {hoveredCode && (
        <div
          role="tooltip"
          style={{
            position: "absolute",
            left: `${cursorPos.xPct}%`,
            top: `${cursorPos.yPct}%`,
            transform: `translate(${placeLeft ? "calc(-100% - 10px)" : "12px"}, ${placeAbove ? "calc(-100% - 10px)" : "12px"})`,
            pointerEvents: "none",
            zIndex: 40,
            minWidth: "184px",
            maxWidth: "230px",
            background: "rgba(17, 26, 22, 0.96)",
            color: "#fafbf7",
            borderRadius: "8px",
            padding: "8px 10px",
            boxShadow: "0 10px 24px rgba(17, 26, 22, 0.28)",
            border: "1px solid rgba(168, 178, 158, 0.3)",
            fontSize: "11.5px",
            lineHeight: 1.4,
          }}
        >
          {hoveredInfo ? (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                <strong style={{ fontSize: "12px", color: "#ffffff" }}>
                  {hoveredInfo.name} ({hoveredInfo.code})
                </strong>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    padding: "1px 6px",
                    borderRadius: "999px",
                    whiteSpace: "nowrap",
                    background: hoveredInfo.noTax
                      ? "rgba(148,163,184,0.25)"
                      : hoveredInfo.inNexus
                        ? "rgba(59,130,246,0.3)"
                        : "rgba(148,163,184,0.2)",
                    color: hoveredInfo.inNexus ? "#93c5fd" : "#cbd5e1",
                  }}
                >
                  {hoveredInfo.noTax ? "No Tax" : hoveredInfo.inNexus ? "In-Nexus" : "Out-of-Nexus"}
                </span>
              </div>
              {hoveredInfo.total > 0 ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 8px", fontSize: "11px" }}>
                  <span style={{ color: "#cbd5e1" }}>Accounts: <strong style={{ color: "#fff" }}>{hoveredInfo.total}</strong></span>
                  <span style={{ color: "#cbd5e1" }}>Health: <strong style={{ color: hoveredInfo.compliancePct >= 80 ? "#4ade80" : hoveredInfo.compliancePct >= 40 ? "#fbbf24" : "#f87171" }}>{hoveredInfo.compliancePct}%</strong></span>
                  <span style={{ color: "#86efac" }}>Valid: <strong>{hoveredInfo.valid}</strong></span>
                  <span style={{ color: "#fca5a5" }}>At Risk: <strong>{hoveredInfo.risk}</strong></span>
                  {(hoveredInfo.pending > 0 || hoveredInfo.expiring > 0) && (
                    <>
                      <span style={{ color: "#93c5fd" }}>Pending: <strong>{hoveredInfo.pending}</strong></span>
                      <span style={{ color: "#fde047" }}>Expiring: <strong>{hoveredInfo.expiring}</strong></span>
                    </>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: "11px", color: "#cbd5e1" }}>
                  {hoveredInfo.noTax ? "No statewide sales tax" : "No customer accounts yet"}
                </div>
              )}
            </>
          ) : (
            <span>{hoveredFallback}</span>
          )}
        </div>
      )}
    </div>
  );
}
