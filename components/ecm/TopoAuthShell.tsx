"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Check, MapPin } from "lucide-react";
import "@/components/ecm/TopoAuthShell.css";

export interface TrailStep {
  num: string;
  label: string;
}

interface TopoAuthShellProps {
  steps: TrailStep[];
  activeStep: number; // 1-based index (1..steps.length)
  children: React.ReactNode;
}

interface NodeCoord {
  x: number;
  y: number;
}

const FOUR_STEP_COORDS: NodeCoord[] = [
  { x: 118, y: 390 },
  { x: 182, y: 268 },
  { x: 134, y: 160 },
  { x: 192, y: 64 },
];

const THREE_STEP_COORDS: NodeCoord[] = [
  { x: 118, y: 390 },
  { x: 182, y: 225 },
  { x: 192, y: 64 },
];

const FOUR_STEP_PATH =
  "M 118 390 C 86 338, 178 308, 182 268 C 186 226, 128 202, 134 160 C 140 116, 198 106, 192 64";

const THREE_STEP_PATH =
  "M 118 390 C 86 320, 178 278, 182 225 C 186 168, 132 135, 192 64";

export function GoogleGIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function SilverSuvTopDown() {
  return (
    <g>
      {/* Realistic soft ambient shadow */}
      <ellipse cx="3" cy="4" rx="19" ry="33" fill="rgba(15, 27, 36, 0.22)" />
      <ellipse cx="2" cy="3" rx="16" ry="29" fill="rgba(15, 27, 36, 0.16)" />

      {/* Subtle wheel tire edges */}
      <rect x="-15.5" y="-17" width="3" height="9" rx="1.2" fill="#1e293b" />
      <rect x="12.5" y="-17" width="3" height="9" rx="1.2" fill="#1e293b" />
      <rect x="-15.5" y="9" width="3" height="9" rx="1.2" fill="#1e293b" />
      <rect x="12.5" y="9" width="3" height="9" rx="1.2" fill="#1e293b" />

      {/* Main metallic silver SUV body */}
      <path
        d="M -11 -25 C -13.5 -23 -14 -16 -14 -8 L -14 14 C -14 21 -12.5 25 -9 26 L 9 26 C 12.5 25 14 21 14 14 L 14 -8 C 14 -16 13.5 -23 11 -25 C 6 -27.5 -6 -27.5 -11 -25 Z"
        fill="url(#suvSilverBody)"
        stroke="#64748b"
        strokeWidth="1"
      />

      {/* Sculpted hood lines & highlight */}
      <path
        d="M -9 -22 C -8 -16 -7.5 -11 -7.5 -8 M 9 -22 C 8 -16 7.5 -11 7.5 -8"
        stroke="#94a3b8"
        strokeWidth="0.9"
        strokeLinecap="round"
        fill="none"
      />
      <ellipse cx="0" cy="-16" rx="6" ry="6" fill="rgba(255,255,255,0.35)" />

      {/* Front Windshield with subtle sky reflection */}
      <path
        d="M -10.5 -8.5 Q 0 -11.5 10.5 -8.5 L 9.2 -1.2 Q 0 -3.2 -9.2 -1.2 Z"
        fill="url(#suvGlass)"
        stroke="#334155"
        strokeWidth="0.6"
      />
      <path
        d="M -7 -7.5 L -1 -2.5 L 2.5 -2.5 L -3.5 -8 Z"
        fill="rgba(255, 255, 255, 0.18)"
      />

      {/* Roof & Panoramic Sunroof */}
      <rect
        x="-9.5"
        y="-1"
        width="19"
        height="18.5"
        rx="3.2"
        fill="url(#suvRoof)"
        stroke="#94a3b8"
        strokeWidth="0.7"
      />
      <rect x="-7.2" y="1" width="14.4" height="12.5" rx="2" fill="#1e293b" />
      <rect x="-5.8" y="2.2" width="11.6" height="4.8" rx="1" fill="#334155" opacity="0.65" />
      <rect x="-5.8" y="8" width="11.6" height="4.2" rx="1" fill="#334155" opacity="0.5" />

      {/* Brushed aluminum roof rails */}
      <line x1="-10.6" y1="-2" x2="-10.6" y2="19" stroke="#475569" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="10.6" y1="-2" x2="10.6" y2="19" stroke="#475569" strokeWidth="1.3" strokeLinecap="round" />

      {/* Rear Window */}
      <path
        d="M -8.5 18.2 L 8.5 18.2 L 9.5 23 L -9.5 23 Z"
        fill="#1e293b"
      />

      {/* Headlights & Rear Taillights */}
      <path d="M -11.5 -24.5 Q -8.5 -25.8 -6 -25" stroke="#fef9c3" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M 6 -25 Q 8.5 -25.8 11.5 -24.5" stroke="#fef9c3" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M -11.5 24 L -7 24.8" stroke="#dc2626" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 7 24.8 L 11.5 24" stroke="#dc2626" strokeWidth="1.8" strokeLinecap="round" />

      {/* Side Mirrors */}
      <path d="M -13.8 -8.5 L -17 -6.8 L -16.5 -4.2 L -13.8 -5.2 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.7" />
      <path d="M 13.8 -8.5 L 17 -6.8 L 16.5 -4.2 L 13.8 -5.2 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.7" />
    </g>
  );
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const subscribeNoop = () => () => {};
const getHomeHrefClient = () =>
  /^app\.saastaxcalc\.com$/i.test(window.location.hostname) ? "https://saastaxcalc.com/" : "/";
const getHomeHrefServer = () => "/";

export function TopoAuthShell({ steps, activeStep, children }: TopoAuthShellProps) {
  const homeHref = useSyncExternalStore(subscribeNoop, getHomeHrefClient, getHomeHrefServer);
  const isFour = steps.length >= 4;
  const coords = isFour ? FOUR_STEP_COORDS : THREE_STEP_COORDS;
  const pathD = isFour ? FOUR_STEP_PATH : THREE_STEP_PATH;

  const clampedIdx = Math.max(0, Math.min(coords.length - 1, activeStep - 1));

  const pathRef = useRef<SVGPathElement | null>(null);
  const currentLenRef = useRef<number>(0);
  const hasInitializedRef = useRef<boolean>(false);

  const [suvPose, setSuvPose] = useState<{ x: number; y: number; angle: number }>(() => ({
    x: coords[0].x,
    y: coords[0].y,
    angle: -18,
  }));
  const [pathMetrics, setPathMetrics] = useState<{ totalLen: number; drawnLen: number }>({
    totalLen: 400,
    drawnLen: 0,
  });

  useEffect(() => {
    const pathEl = pathRef.current;
    if (!pathEl) return;

    const totalLen = pathEl.getTotalLength();
    const targetCoord = coords[clampedIdx];

    // Find closest length along the Bezier curve to the target node coordinate
    let bestLen = 0;
    let bestDist = Infinity;
    const samples = 240;
    for (let i = 0; i <= samples; i++) {
      const l = (i / samples) * totalLen;
      const pt = pathEl.getPointAtLength(l);
      const d = (pt.x - targetCoord.x) ** 2 + (pt.y - targetCoord.y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestLen = l;
      }
    }

    const computePoseAt = (len: number) => {
      const clamped = Math.max(0, Math.min(totalLen, len));
      const pt = pathEl.getPointAtLength(clamped);
      const ahead = pathEl.getPointAtLength(Math.min(totalLen, clamped + 3));
      const behind = pathEl.getPointAtLength(Math.max(0, clamped - 3));
      const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI + 90;
      return { x: pt.x, y: pt.y, angle };
    };

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      currentLenRef.current = bestLen;
      setSuvPose(computePoseAt(bestLen));
      setPathMetrics({ totalLen, drawnLen: bestLen });
      return;
    }

    const startLen = currentLenRef.current;
    if (Math.abs(bestLen - startLen) < 1) {
      setSuvPose(computePoseAt(bestLen));
      setPathMetrics({ totalLen, drawnLen: bestLen });
      return;
    }

    let rafId = 0;
    const duration = 760;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeInOutCubic(progress);
      const lenNow = startLen + (bestLen - startLen) * eased;

      currentLenRef.current = lenNow;
      setSuvPose(computePoseAt(lenNow));
      setPathMetrics({ totalLen, drawnLen: lenNow });

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clampedIdx, isFour]);

  return (
    <div className="stc-auth-page">
      {/* Subtle Topographic Contour Backdrop */}
      <div className="stc-auth-backdrop" aria-hidden="true">
        <svg className="stc-auth-topo-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <g fill="none" stroke="#cfd8c8" strokeWidth="1">
            <path d="M-80 180 C 180 120, 320 260, 560 190 S 980 80, 1280 210 S 1520 180, 1600 140" />
            <path d="M-80 230 C 170 170, 330 310, 580 240 S 990 130, 1290 260 S 1520 230, 1600 190" />
            <path d="M-80 285 C 160 225, 340 365, 600 295 S 1000 185, 1300 315 S 1520 285, 1600 245" />
            <path d="M-80 560 C 200 490, 390 620, 660 540 S 1060 440, 1340 570 S 1520 530, 1600 500" />
            <path d="M-80 615 C 210 545, 400 675, 670 595 S 1070 495, 1350 625 S 1520 585, 1600 555" />
            <path d="M-80 670 C 220 600, 410 730, 680 650 S 1080 550, 1360 680 S 1520 640, 1600 610" />
            <ellipse cx="460" cy="190" rx="180" ry="75" />
            <ellipse cx="460" cy="190" rx="125" ry="48" />
            <ellipse cx="1020" cy="700" rx="220" ry="95" />
            <ellipse cx="1020" cy="700" rx="150" ry="62" />
          </g>
          <text x="112" y="540" fill="#7c877c" fontSize="13" transform="rotate(-12 112 540)">
            3000
          </text>
          <text x="435" y="160" fill="#7c877c" fontSize="13" transform="rotate(-24 435 160)">
            3200
          </text>
          <text x="640" y="765" fill="#7c877c" fontSize="13" transform="rotate(-28 640 765)">
            3200
          </text>
        </svg>
      </div>

      {/* Top Bar */}
      <header className="stc-auth-topbar">
        <div className="stc-auth-topbar-inner">
          <a href={homeHref} className="stc-auth-logo">
            SaaSTaxCalc
          </a>
          <a href={homeHref} className="stc-auth-back">
            <ArrowLeft size={14} /> Back to home
          </a>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="stc-auth-main">
        {/* Mobile Compact Stepper */}
        <div className="stc-auth-mob-stepper" aria-label="Progress steps">
          {steps.map((st, idx) => {
            const stepNum = idx + 1;
            const stateClass =
              stepNum < activeStep
                ? "is-done"
                : stepNum === activeStep
                  ? "is-active"
                  : "is-upcoming";
            return (
              <div key={st.num} className={`stc-mob-step-item ${stateClass}`}>
                <span className="stc-mob-step-dot">
                  {stepNum < activeStep ? <Check size={11} strokeWidth={3} /> : st.num}
                </span>
                <span>{st.label}</span>
              </div>
            );
          })}
        </div>

        {/* Left Animated Trail + Curve-Following Realistic Silver SUV */}
        <section className="stc-auth-trail-col" aria-label="Onboarding route">
          <div className="stc-auth-trail-canvas">
            <svg className="stc-auth-trail-svg" viewBox="0 0 380 440">
              <defs>
                <linearGradient id="suvSilverBody" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="35%" stopColor="#e2e8f0" />
                  <stop offset="72%" stopColor="#cbd5e1" />
                  <stop offset="100%" stopColor="#94a3b8" />
                </linearGradient>
                <linearGradient id="suvGlass" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="55%" stopColor="#0f172a" />
                  <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
                <linearGradient id="suvRoof" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#cbd5e1" />
                  <stop offset="50%" stopColor="#f1f5f9" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
              </defs>

              {/* Dashed Upcoming Route */}
              <path ref={pathRef} d={pathD} className="stc-trail-base-dash" />

              {/* Solid Completed / Active Route synced with SUV */}
              <path
                d={pathD}
                strokeDasharray={pathMetrics.totalLen}
                strokeDashoffset={Math.max(0, pathMetrics.totalLen - pathMetrics.drawnLen)}
                className="stc-trail-active-line"
              />

              {/* Curve-Following Realistic Silver SUV */}
              <g
                transform={`translate(${suvPose.x}, ${suvPose.y}) rotate(${suvPose.angle})`}
              >
                <SilverSuvTopDown />
              </g>
            </svg>

            {/* Step Nodes Overlaid at Exact SVG Coordinates */}
            {steps.map((st, idx) => {
              const stepNum = idx + 1;
              const coord = coords[idx];
              if (!coord) return null;
              const isDone = stepNum < activeStep;
              const isActive = stepNum === activeStep;
              const isSummit = idx === steps.length - 1;
              const stateClass = isDone
                ? "is-done"
                : isActive
                  ? "is-active"
                  : "is-upcoming";

              return (
                <div
                  key={st.num}
                  className={`stc-trail-step-node ${stateClass}`}
                  style={{
                    left: `${(coord.x / 380) * 100}%`,
                    top: `${(coord.y / 440) * 100}%`,
                  }}
                >
                  {isSummit && (
                    <span className="stc-trail-summit-pin" aria-hidden="true">
                      <MapPin size={18} strokeWidth={2.2} />
                    </span>
                  )}

                  <span className="stc-trail-num-chip">{st.num}</span>
                  <span className="stc-trail-dot" />

                  <div className="stc-trail-label-box">
                    <span className="stc-trail-label-title">{st.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Floating Card */}
        <section className="stc-auth-card">{children}</section>
      </main>
    </div>
  );
}
