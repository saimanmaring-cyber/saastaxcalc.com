"use client";

import React from "react";
import usStatesMapRaw from "@/data/us_states_map.json";

interface StateShape {
  code: string;
  name: string;
  d: string;
}

const US_STATE_SHAPES: StateShape[] = usStatesMapRaw as StateShape[];

// Deterministic homepage sage-forest shading tiers across all 50 states
const TIER_DEEP = new Set(["CA", "TX", "NY", "FL", "IL", "WA", "CO", "MA", "PA", "GA", "NC", "VA"]);
const TIER_MID = new Set(["OH", "MI", "NJ", "AZ", "MN", "WI", "IN", "TN", "MO", "MD", "UT", "CT", "NV", "SC", "KY"]);
const TIER_SOFT = new Set(["OR", "DE", "MT", "NH", "AK", "HI", "IA", "KS", "NE", "OK", "AR", "LA", "AL", "MS", "NM"]);

function getStateShade(code: string): string {
  if (TIER_DEEP.has(code)) return "#23362c";
  if (TIER_MID.has(code)) return "#496a51";
  if (TIER_SOFT.has(code)) return "#7b9e84";
  return "#c5d8c8";
}

/**
 * Lightweight, crisp angled laptop dashboard illustration featuring the real
 * U.S. Census Bureau 50-state SVG map in the main homepage sage-forest palette.
 */
export function SignupLaptopMapIllustration() {
  return (
    <div className="stc-su-laptop-wrap" aria-hidden="true">
      <div className="stc-su-laptop-stage">
        <div className="stc-su-laptop-lid">
          <div className="stc-su-laptop-cam" />
          <div className="stc-su-laptop-screen">
            {/* Left dark-forest mini sidebar */}
            <div className="stc-su-lap-sidebar">
              <span className="stc-su-lap-logo-bar" />
              <span className="stc-su-lap-nav" />
              <span className="stc-su-lap-nav is-mid" />
              <span className="stc-su-lap-nav is-short" />
              <span className="stc-su-lap-nav is-mid" />
            </div>

            {/* Center real 50-state US map */}
            <div className="stc-su-lap-map-col">
              <svg
                viewBox="0 0 975 610"
                className="stc-su-lap-map-svg"
                role="presentation"
              >
                {US_STATE_SHAPES.map((st) => (
                  <path
                    key={st.code}
                    d={st.d}
                    fill={getStateShade(st.code)}
                    stroke="#ffffff"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                ))}
              </svg>
            </div>

            {/* Right mini charts: top pill header + 6 vertical bars + thick donut */}
            <div className="stc-su-lap-charts">
              <div className="stc-su-lap-top-bar" />

              <div className="stc-su-lap-bars-card">
                <div className="stc-su-lap-bars">
                  <span style={{ height: "34%", background: "#c5d8c8" }} />
                  <span style={{ height: "54%", background: "#9ab7a0" }} />
                  <span style={{ height: "42%", background: "#b3cbb7" }} />
                  <span style={{ height: "72%", background: "#6e9277" }} />
                  <span style={{ height: "56%", background: "#89aa91" }} />
                  <span style={{ height: "94%", background: "#496a51" }} />
                </div>
              </div>

              <div className="stc-su-lap-donut-card">
                <svg viewBox="0 0 64 64" className="stc-su-lap-donut-svg">
                  <circle
                    cx="32"
                    cy="32"
                    r="21"
                    fill="none"
                    stroke="#dce6dc"
                    strokeWidth="10"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="21"
                    fill="none"
                    stroke="#23362c"
                    strokeWidth="10"
                    strokeDasharray="62 132"
                    strokeDashoffset="18"
                    strokeLinecap="butt"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="21"
                    fill="none"
                    stroke="#6e9277"
                    strokeWidth="10"
                    strokeDasharray="34 132"
                    strokeDashoffset="-44"
                    strokeLinecap="butt"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Sleek light silver-cream tapered laptop base + floor shadow */}
        <div className="stc-su-laptop-base">
          <div className="stc-su-laptop-notch" />
        </div>
        <div className="stc-su-laptop-shadow" />
      </div>
    </div>
  );
}

/**
 * Crisp miniature U.S. map outline icon for the Login page "Nexus Tracking" badge,
 * rendered from the real U.S. Census Bureau contiguous 48-state SVG shapes.
 */
export function LoginMiniUsMapIcon() {
  const contiguous = US_STATE_SHAPES.filter((s) => s.code !== "AK" && s.code !== "HI");
  return (
    <svg
      viewBox="60 35 860 510"
      width="30"
      height="20"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      {contiguous.map((st) => (
        <path
          key={st.code}
          d={st.d}
          fill="#edf2e6"
          stroke="#17231d"
          strokeWidth="12"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
