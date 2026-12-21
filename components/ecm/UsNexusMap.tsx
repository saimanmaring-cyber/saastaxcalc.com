"use client";

import React, { useState } from "react";
import usStatesMapRaw from "@/data/us_states_map.json";

export type UsStateCoverageStatus = "compliant" | "expiring" | "missing" | "not_in_nexus";

export interface UsStateCoverageDatum {
  state: string;
  status: UsStateCoverageStatus;
  total: number;
  valid: number;
  expiring: number;
  missing: number;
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

const STATUS_FILL: Record<UsStateCoverageStatus, string> = {
  compliant: "#2c5e3f",
  expiring: "#e8a938",
  missing: "#c95438",
  not_in_nexus: "#d8dbd0",
};

const STATUS_HOVER: Record<UsStateCoverageStatus, string> = {
  compliant: "#193b25",
  expiring: "#c68516",
  missing: "#a83c22",
  not_in_nexus: "#b7c2b2",
};

const STATUS_LABEL: Record<UsStateCoverageStatus, string> = {
  compliant: "Compliant",
  expiring: "Expiring Soon",
  missing: "Action Needed / Missing",
  not_in_nexus: "Not in Nexus",
};

// Smaller northeastern / tiny states where font size should be slightly tighter
const SMALL_LABEL_STATES = new Set(["CT", "DE", "DC", "MD", "MA", "NH", "NJ", "RI", "VT", "HI"]);

export function UsNexusMap({
  stateData,
  selectedState,
  onSelectState,
  disableHover,
}: {
  stateData: Record<string, UsStateCoverageDatum>;
  selectedState?: string | null;
  onSelectState?: (stateCode: string) => void;
  disableHover?: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!hovered) return;
    const onOutsideTouch = (e: TouchEvent | PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setHovered(null);
      }
    };
    document.addEventListener("touchstart", onOutsideTouch, { passive: true });
    document.addEventListener("pointerdown", onOutsideTouch);
    return () => {
      document.removeEventListener("touchstart", onOutsideTouch);
      document.removeEventListener("pointerdown", onOutsideTouch);
    };
  }, [hovered]);

  const activeCode = disableHover ? (selectedState || null) : (hovered || selectedState || null);
  const activeShape = activeCode ? US_STATE_SHAPES.find((s) => s.code === activeCode) : null;
  const activeDatum = activeCode ? stateData[activeCode] : undefined;

  const tooltipStyle = React.useMemo<React.CSSProperties>(() => {
    if (!activeShape) return {};
    const xPct = (activeShape.lx / 975) * 100;
    const yPct = (activeShape.ly / 610) * 100;
    const onRightHalf = xPct > 55;
    const onBottomHalf = yPct > 58;
    return {
      position: "absolute",
      left: onRightHalf ? undefined : `clamp(6px, calc(${xPct.toFixed(1)}% + 10px), calc(100% - 170px))`,
      right: onRightHalf ? `clamp(6px, calc(${(100 - xPct).toFixed(1)}% + 10px), calc(100% - 170px))` : undefined,
      top: onBottomHalf ? undefined : `clamp(4px, calc(${yPct.toFixed(1)}% + 10px), calc(100% - 42px))`,
      bottom: onBottomHalf ? `clamp(4px, calc(${(100 - yPct).toFixed(1)}% + 10px), calc(100% - 42px))` : undefined,
      background: "rgba(23, 35, 29, 0.95)",
      color: "#fafbf7",
      padding: "5px 10px",
      borderRadius: "6px",
      fontSize: "11.5px",
      lineHeight: 1.35,
      pointerEvents: "none",
      zIndex: 5,
      maxWidth: "220px",
      boxShadow: "0 4px 12px rgba(11,34,71,0.22)",
    };
  }, [activeShape]);

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      <svg
        viewBox="0 0 975 610"
        width="100%"
        style={{ display: "block", height: "auto", maxHeight: "245px" }}
        role="img"
        aria-label="Official U.S. Nexus and Certificate Coverage Map"
      >
        {/* Render all state boundaries first so borders stay crisp */}
        {US_STATE_SHAPES.map((st) => {
          const datum = stateData[st.code];
          const status: UsStateCoverageStatus = datum?.status || "not_in_nexus";
          const isHovered = !disableHover && hovered === st.code;
          const isSelected = selectedState === st.code;
          const fill = isHovered || isSelected ? STATUS_HOVER[status] : STATUS_FILL[status];

          return (
            <path
              key={st.code}
              d={st.d}
              fill={fill}
              stroke="#ffffff"
              strokeWidth={isSelected || isHovered ? 2 : 1.15}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              tabIndex={onSelectState ? 0 : undefined}
              role={onSelectState ? "button" : undefined}
              aria-label={onSelectState ? `${st.name} (${st.code}) — ${STATUS_LABEL[status]}` : undefined}
              style={{ cursor: onSelectState ? "pointer" : "default", transition: disableHover ? undefined : "fill 0.14s ease" }}
              onMouseEnter={disableHover ? undefined : () => setHovered(st.code)}
              onMouseLeave={disableHover ? undefined : () => setHovered(null)}
              onFocus={disableHover ? undefined : () => setHovered(st.code)}
              onBlur={disableHover ? undefined : () => setHovered(null)}
              onTouchStart={disableHover ? undefined : () => setHovered(st.code)}
              onClick={() => onSelectState?.(st.code)}
              onKeyDown={
                onSelectState
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectState(st.code);
                      }
                    }
                  : undefined
              }
            />
          );
        })}

        {/* Render labels on top of active/hovered states so they are never clipped by neighboring borders */}
        {US_STATE_SHAPES.map((st) => {
          const datum = stateData[st.code];
          const status: UsStateCoverageStatus = datum?.status || "not_in_nexus";
          const isHovered = !disableHover && hovered === st.code;
          const isSelected = selectedState === st.code;
          const showLabel = status !== "not_in_nexus" || isHovered || isSelected;
          if (!showLabel) return null;

          const isSmall = SMALL_LABEL_STATES.has(st.code);
          return (
            <text
              key={`lbl-${st.code}`}
              x={st.lx}
              y={st.ly}
              textAnchor="middle"
              dominantBaseline="central"
              fill={status === "not_in_nexus" ? "#17231d" : "#ffffff"}
              fontSize={isSmall ? "11" : "13.5"}
              fontWeight="800"
              style={{
                pointerEvents: "none",
                userSelect: "none",
                textShadow: status === "not_in_nexus" ? "none" : "0 1px 2px rgba(0,0,0,0.35)",
              }}
            >
              {st.code}
            </text>
          );
        })}
      </svg>

      {!disableHover && activeShape && (
        <div style={tooltipStyle}>
          <strong>
            {activeShape.name} ({activeShape.code})
          </strong>{" "}
          · {STATUS_LABEL[activeDatum?.status || "not_in_nexus"]}
          {activeDatum && activeDatum.total > 0 && (
            <span style={{ color: "#bfdbfe" }}>
              {" "}
              — {activeDatum.valid}/{activeDatum.total} valid
            </span>
          )}
        </div>
      )}
    </div>
  );
}
