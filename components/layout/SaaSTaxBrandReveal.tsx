"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import "@/components/layout/SaaSTaxBrandReveal.css";
import {
  clearBrandReveal,
  getBrandReveal,
  getServerBrandReveal,
  subscribeBrandReveal,
} from "@/lib/shared/brandRevealStore";

/**
 * SaaSTaxCalc brand reveal — the animated logo moment shown around sign-in and sign-up.
 *
 * Two modes, both driven by CSS timelines (no animation library, no requestAnimationFrame):
 *
 *  - `overlay` (default): a full-screen curved navy wipe that takes over the viewport while the
 *    real logo tile (public/logo-square.webp) is revealed: the tile settles in with a gentle
 *    overshoot, a shine sweeps across it, a gold ring pulses out, the crown gets a twinkle and the
 *    wordmark types itself in beneath. Perfectly timeable from the parent via `durationMs`.
 *
 *  - `inline`: a compact, non-blocking version used inside the two auth pages — the logo quietly
 *    animates itself in place above the form (or above the OTP step) and, when the form is busy,
 *    a gold progress line runs underneath it.
 *
 * Accessibility: every animation is disabled under `prefers-reduced-motion: reduce` (the reveal
 * still appears, it just doesn't move). The overlay is decorative and marked `aria-hidden`; the
 * inline variant exposes a polite live status for screen readers.
 */

/**
 * Waits for the next page to actually be visible before letting go of the reveal.
 *
 * `window.location.assign()` and `router.replace()` both take an unknown amount of time — on a
 * cold dashboard that can be seconds. Navigate first, then call this from a timer: it resolves
 * as soon as the document is hidden or a new document has loaded, so the overlay never lingers
 * as a blank/faded screen while the next page boots.
 */
export function waitForNextPageOrTimeout(ms: number): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener("pagehide", finish);
      window.removeEventListener("beforeunload", finish);
      resolve();
    };
    window.addEventListener("pagehide", finish, { once: true });
    window.addEventListener("beforeunload", finish, { once: true });
    window.setTimeout(finish, ms);
  });
}

const WORDMARK = "SaaSTaxCalc";
const WORDMARK_TAIL = ".com";

export type SaaSTaxBrandRevealProps = {
  mode?: "overlay" | "inline";
  /** Inline mode: gentle breathing loop while the form is submitting. */
  busy?: boolean;
  title?: string;
  subtitle?: string;
  /** Total lifetime of the overlay in milliseconds (default 3200). */
  durationMs?: number;
};

export function SaaSTaxLogoMark({ className }: { className?: string }) {
  return (
    <span className={`stc-br-mark ${className || ""}`} aria-hidden="true">
      <span className="stc-br-mark-inner">
        {/* The real brand tile, unmodified — no re-drawn artwork. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="stc-br-tile" src="/logo-square.webp" alt="" width={200} height={200} decoding="async" fetchPriority="high" />
        <span className="stc-br-shine" />
        <span className="stc-br-crown-spark" />
      </span>
    </span>
  );
}

function Wordmark() {
  return (
    <span className="stc-br-word" aria-hidden="true">
      {Array.from(WORDMARK).map((letter, index) => (
        <span className="stc-br-letter" style={{ animationDelay: `${860 + index * 34}ms` }} key={`${letter}-${index}`}>
          {letter}
        </span>
      ))}
      <span className="stc-br-letter stc-br-letter--tail" style={{ animationDelay: `${860 + WORDMARK.length * 34}ms` }}>
        {WORDMARK_TAIL}
      </span>
    </span>
  );
}

export function SaaSTaxBrandReveal({
  mode = "overlay",
  busy = false,
  title,
  subtitle,
  durationMs = 2800,
}: SaaSTaxBrandRevealProps) {
  if (mode === "inline") {
    return (
      <div className={`stc-br-inline${busy ? " stc-br-inline--busy" : ""}`} role="status">
        <span className="stc-br-inline-logo">
          <SaaSTaxLogoMark />
          <span className="stc-br-inline-ring" aria-hidden="true" />
        </span>
        <span className="stc-br-sr">SaaSTaxCalc</span>
      </div>
    );
  }

  return (
    <div
      className="stc-br-overlay"
      style={{ ["--stc-br-duration" as string]: `${Math.max(1200, durationMs)}ms` }}
      aria-hidden="true"
    >
      <div className="stc-br-wash" />
      <div className="stc-br-arc" />
      <div className="stc-br-glow" />

      <div className="stc-br-stack">
        <span className="stc-br-badge-wrap">
          <span className="stc-br-ring stc-br-ring--1" />
          <span className="stc-br-ring stc-br-ring--2" />
          <SaaSTaxLogoMark />
        </span>

        <div className="stc-br-text">
          <Wordmark />
          {title ? <p className="stc-br-title">{title}</p> : null}
          {subtitle ? (
            <p className="stc-br-subtitle">
              <span className="stc-br-subtitle-text">{subtitle}</span>
              <span className="stc-br-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </p>
          ) : null}
          <span className="stc-br-progress" aria-hidden="true">
            <span className="stc-br-progress-fill" />
          </span>
        </div>
      </div>
    </div>
  );
}

export default SaaSTaxBrandReveal;

/**
 * Mounts the full-screen reveal from a store signal and keeps it mounted for exactly
 * `durationMs`, measured from when it actually renders. Because this host lives in the
 * exemptions layout it survives the login → dashboard route change, so the animation is no
 * longer hostage to how long navigation takes.
 */
export function SaaSTaxBrandRevealHost({ durationMs = 3200 }: { durationMs?: number }) {
  const reveal = useSyncExternalStore(subscribeBrandReveal, getBrandReveal, getServerBrandReveal);
  // Derive the visible overlay from the store instead of copying it into state inside an
  // effect: the store already holds the one-shot payload, and the timer only has to clear it.
  const [dismissedId, setDismissedId] = useState<number | null>(null);

  useEffect(() => {
    if (!reveal || reveal.id === dismissedId) return;
    const { id } = reveal;
    const timer = window.setTimeout(() => {
      setDismissedId(id);
      clearBrandReveal();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [reveal, dismissedId, durationMs]);

  if (!reveal || reveal.id === dismissedId) return null;
  return (
    <SaaSTaxBrandReveal
      durationMs={durationMs}
      title={reveal.payload.title}
      subtitle={reveal.payload.subtitle}
    />
  );
}
