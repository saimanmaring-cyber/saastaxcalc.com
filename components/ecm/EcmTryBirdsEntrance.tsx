"use client";

import React, { useEffect, useState } from "react";

interface BirdSpec {
  id: number;
  /** Starting perched position (% of 720x340 SVG viewBox) */
  x: number;
  y: number;
  scale: number;
  facing: 1 | -1;
  /** Flight target vector (px in viewBox space) */
  tx: number;
  ty: number;
  /** Peak arc height during launch */
  arcY: number;
  /** Target rotation (deg) in flight */
  rot: number;
  /** Launch delay after scatter starts (ms) */
  launchDelayMs: number;
  /** Wing flap period (ms) */
  flapMs: number;
  /** Feather color palette */
  bodyColor: string;
  wingColor: string;
  bellyColor: string;
}

const BIRDS: BirdSpec[] = [
  {
    id: 1,
    x: 195,
    y: 162,
    scale: 0.92,
    facing: -1,
    tx: -310,
    ty: -210,
    arcY: -55,
    rot: -24,
    launchDelayMs: 0,
    flapMs: 145,
    bodyColor: "#284333",
    wingColor: "#1b2e23",
    bellyColor: "#d9dfd3",
  },
  {
    id: 2,
    x: 252,
    y: 138,
    scale: 1.04,
    facing: -1,
    tx: -185,
    ty: -275,
    arcY: -70,
    rot: -14,
    launchDelayMs: 65,
    flapMs: 130,
    bodyColor: "#395944",
    wingColor: "#243b2c",
    bellyColor: "#e8ece2",
  },
  {
    id: 3,
    x: 318,
    y: 152,
    scale: 0.86,
    facing: 1,
    tx: -40,
    ty: -290,
    arcY: -85,
    rot: 6,
    launchDelayMs: 110,
    flapMs: 155,
    bodyColor: "#48654e",
    wingColor: "#2d4233",
    bellyColor: "#f0eee6",
  },
  {
    id: 4,
    x: 374,
    y: 124,
    scale: 1.08,
    facing: 1,
    tx: 135,
    ty: -270,
    arcY: -78,
    rot: 18,
    launchDelayMs: 35,
    flapMs: 138,
    bodyColor: "#243d2e",
    wingColor: "#16271d",
    bellyColor: "#dfe4d8",
  },
  {
    id: 5,
    x: 432,
    y: 146,
    scale: 0.94,
    facing: 1,
    tx: 290,
    ty: -225,
    arcY: -60,
    rot: 28,
    launchDelayMs: 90,
    flapMs: 142,
    bodyColor: "#546b56",
    wingColor: "#354737",
    bellyColor: "#ecebe2",
  },
  {
    id: 6,
    x: 492,
    y: 168,
    scale: 0.88,
    facing: 1,
    tx: 340,
    ty: -120,
    arcY: -45,
    rot: 22,
    launchDelayMs: 140,
    flapMs: 128,
    bodyColor: "#314d3b",
    wingColor: "#1f3326",
    bellyColor: "#e2e6db",
  },
  {
    id: 7,
    x: 288,
    y: 184,
    scale: 0.82,
    facing: -1,
    tx: -295,
    ty: -95,
    arcY: -40,
    rot: -18,
    launchDelayMs: 155,
    flapMs: 150,
    bodyColor: "#425b47",
    wingColor: "#27382b",
    bellyColor: "#eae9df",
  },
];

/**
 * Realistic botanical branches + 7 perched birds entrance animation for /try.
 * Appears briefly near the center of the viewport on entry, then all 7 birds
 * scatter and fly off in 7 distinct directions before fading cleanly away.
 */
export function EcmTryBirdsEntrance({ active }: { active: boolean }) {
  const [phase, setPhase] = useState<"idle" | "perched" | "scattering" | "fading" | "done">("idle");

  useEffect(() => {
    if (!active) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setPhase("done");
      return;
    }

    setPhase("perched");
    const tScatter = window.setTimeout(() => setPhase("scattering"), 680);
    const tFade = window.setTimeout(() => setPhase("fading"), 2750);
    const tDone = window.setTimeout(() => setPhase("done"), 3450);

    return () => {
      window.clearTimeout(tScatter);
      window.clearTimeout(tFade);
      window.clearTimeout(tDone);
    };
  }, [active]);

  if (!active || phase === "idle" || phase === "done") return null;

  const isScattering = phase === "scattering" || phase === "fading";
  const isFading = phase === "fading";

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10055,
        pointerEvents: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        opacity: isFading ? 0 : 1,
        transition: "opacity 680ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <svg
        viewBox="0 0 720 340"
        style={{
          width: "min(760px, 96vw)",
          height: "auto",
          overflow: "visible",
          filter: "drop-shadow(0 12px 24px rgba(17, 34, 24, 0.14))",
        }}
      >
        <defs>
          <linearGradient id="ecmBranchBarkMain" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3c342b" stopOpacity="0.1" />
            <stop offset="18%" stopColor="#463b2f" stopOpacity="0.96" />
            <stop offset="78%" stopColor="#524638" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#3c342b" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="ecmBranchBarkTwig" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4a3f32" />
            <stop offset="100%" stopColor="#6b5c49" />
          </linearGradient>
        </defs>

        {/* Botanical Branches with subtle recoil when birds launch */}
        <g
          className={isScattering ? "ecm-branch-recoil" : "ecm-branch-enter"}
          style={{ transformOrigin: "360px 180px" }}
        >
          {/* Main sweeping bough */}
          <path
            d="M 85 215 Q 210 176 348 164 T 630 144"
            fill="none"
            stroke="url(#ecmBranchBarkMain)"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          {/* Secondary upper fork */}
          <path
            d="M 225 182 Q 290 140 385 124 Q 445 114 510 118"
            fill="none"
            stroke="url(#ecmBranchBarkTwig)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          {/* Lower right twig */}
          <path
            d="M 380 162 Q 442 152 528 172"
            fill="none"
            stroke="url(#ecmBranchBarkTwig)"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          {/* Small left-bottom twig */}
          <path
            d="M 235 180 Q 268 192 315 184"
            fill="none"
            stroke="url(#ecmBranchBarkTwig)"
            strokeWidth="3.1"
            strokeLinecap="round"
          />

          {/* Natural sage leaves along the branches */}
          {[
            { x: 158, y: 192, r: -28, s: 1.0 },
            { x: 174, y: 204, r: 16, s: 0.85 },
            { x: 268, y: 138, r: -34, s: 0.9 },
            { x: 344, y: 128, r: -18, s: 1.05 },
            { x: 404, y: 120, r: 22, s: 0.95 },
            { x: 472, y: 118, r: -15, s: 0.85 },
            { x: 545, y: 146, r: 14, s: 0.92 },
            { x: 515, y: 174, r: 28, s: 0.82 },
            { x: 298, y: 190, r: 20, s: 0.8 },
          ].map((leaf, idx) => (
            <path
              key={idx}
              d="M 0 0 C 7 -7, 18 -6, 24 0 C 18 6, 7 7, 0 0 Z"
              fill={idx % 2 === 0 ? "#4f7257" : "#67896b"}
              opacity="0.9"
              transform={`translate(${leaf.x}, ${leaf.y}) rotate(${leaf.r}) scale(${leaf.s})`}
            />
          ))}
        </g>

        {/* 7 Realistic Birds */}
        {BIRDS.map((b) => (
          <g
            key={b.id}
            style={{
              transform: isScattering
                ? `translate(${b.x + b.tx}px, ${b.y + b.ty}px) rotate(${b.rot}deg) scale(${b.scale * 0.42})`
                : `translate(${b.x}px, ${b.y}px) rotate(0deg) scale(${b.scale})`,
              opacity: isScattering ? 0 : 1,
              transition: isScattering
                ? `transform 1850ms cubic-bezier(0.22, 0.68, 0.25, 1) ${b.launchDelayMs}ms, opacity 1450ms ease-out ${b.launchDelayMs + 420}ms`
                : "transform 420ms ease-out",
            }}
          >
            <g transform={`scale(${b.facing}, 1)`}>
              {/* Tail feathers */}
              <path
                d="M -11 2 L -25 8 L -22 1 L -26 -2 L -11 -1 Z"
                fill={b.wingColor}
              />
              {/* Streamlined songbird body */}
              <ellipse cx="0" cy="0" rx="12" ry="7.5" fill={b.bodyColor} />
              {/* Soft pale breast */}
              <path
                d="M -4 3 C 2 7.5, 10 5, 11 0 C 6 2, 0 3.5, -4 3 Z"
                fill={b.bellyColor}
                opacity="0.92"
              />
              {/* Head */}
              <circle cx="10.5" cy="-5.2" r="5.6" fill={b.bodyColor} />
              {/* Sharp beak */}
              <path d="M 15.2 -6.2 L 21.5 -4.6 L 15.2 -3.2 Z" fill="#d49b38" />
              {/* Crisp eye with catchlight */}
              <circle cx="12.1" cy="-6" r="1.25" fill="#111827" />
              <circle cx="12.5" cy="-6.3" r="0.4" fill="#ffffff" />

              {!isScattering ? (
                /* Perched folded wing + tiny feet gripping branch */
                <>
                  <path
                    d="M -8 -2 C -1 -5, 7 -3, 8 2 C 2 4, -5 3, -8 -2 Z"
                    fill={b.wingColor}
                  />
                  <path
                    d="M -2 7 L -3 11 M 3 7 L 2 11"
                    stroke="#3c342b"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                /* Articulated flapping wings in flight */
                <g>
                  <path
                    d="M -3 -2 C -10 -18, -2 -26, 7 -15 C 5 -7, 2 -3, -3 -2 Z"
                    fill={b.wingColor}
                    className="ecm-bird-wing-flap"
                    style={{
                      transformOrigin: "0px -2px",
                      animationDuration: `${b.flapMs}ms`,
                    }}
                  />
                  <path
                    d="M 1 -1 C 6 -16, 15 -22, 18 -11 C 13 -5, 7 -2, 1 -1 Z"
                    fill={b.bodyColor}
                    opacity="0.82"
                    className="ecm-bird-wing-flap-back"
                    style={{
                      transformOrigin: "2px -1px",
                      animationDuration: `${b.flapMs}ms`,
                    }}
                  />
                </g>
              )}
            </g>
          </g>
        ))}
      </svg>

      <style jsx>{`
        @keyframes ecmBranchEnter {
          0% {
            opacity: 0;
            transform: scale(0.95) translateY(8px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        @keyframes ecmBranchRecoil {
          0% {
            transform: translateY(0px) rotate(0deg);
          }
          28% {
            transform: translateY(5px) rotate(0.9deg);
          }
          65% {
            transform: translateY(-2px) rotate(-0.4deg);
          }
          100% {
            transform: translateY(0px) rotate(0deg);
          }
        }
        @keyframes ecmBirdWingFlap {
          0%, 100% {
            transform: scaleY(1) rotate(-8deg);
          }
          50% {
            transform: scaleY(-0.78) rotate(16deg);
          }
        }
        @keyframes ecmBirdWingFlapBack {
          0%, 100% {
            transform: scaleY(0.92) rotate(6deg);
          }
          50% {
            transform: scaleY(-0.7) rotate(-14deg);
          }
        }
        .ecm-branch-enter {
          animation: ecmBranchEnter 480ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .ecm-branch-recoil {
          animation: ecmBranchRecoil 620ms ease-out forwards;
        }
        .ecm-bird-wing-flap {
          animation: ecmBirdWingFlap 140ms ease-in-out infinite;
        }
        .ecm-bird-wing-flap-back {
          animation: ecmBirdWingFlapBack 140ms ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
