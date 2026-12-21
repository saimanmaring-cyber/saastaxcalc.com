"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A dropdown that is NOT clipped by an ancestor scroll container.
 *
 * The customer table lives inside `.ecm2-table-wrap`, which sets
 * `overflow-x: auto`. Per the CSS Overflow spec that also makes overflow-y
 * compute to `auto`, so the card is a scroll box on both axes and any
 * absolutely-positioned child is clipped at its edge — the row "more actions"
 * menu used to be cut off, hiding items like "Delete Account".
 *
 * This component renders its panel into `document.body` via a portal and
 * positions it `fixed`, measured from the trigger. It flips above the trigger
 * when there is not enough room below, which is the check the old
 * array-index heuristic was trying to approximate.
 */
export interface EcmRowActionMenuProps {
  /** Render the trigger. Receives the click handler that toggles the panel. */
  trigger: (props: {
    ref: React.RefObject<HTMLButtonElement | null>;
    onClick: (e: React.MouseEvent) => void;
    "aria-expanded": boolean;
    "aria-haspopup": "menu";
  }) => React.ReactNode;
  /** Panel contents. Invoked with a `close` callback. */
  children: (close: () => void) => React.ReactNode;
  /** Panel width in px, used for horizontal alignment. Default 180. */
  width?: number;
  /** Accessible name for the menu. */
  ariaLabel?: string;
}

const GAP = 6;
const EDGE = 8; // keep this much distance from the viewport edge

export function EcmRowActionMenu({
  trigger,
  children,
  width = 180,
  ariaLabel = "Row actions",
}: EcmRowActionMenuProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const close = () => {
    setOpen(false);
    setPos(null);
  };

  // Measure after paint so the panel's real height is known, then decide
  // whether to open downward or flip upward.
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = triggerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const panelHeight = panelRef.current?.offsetHeight ?? 0;
    const roomBelow = window.innerHeight - rect.bottom;
    const openUp = roomBelow < panelHeight + GAP + EDGE && rect.top > roomBelow;

    const top = openUp ? rect.top - panelHeight - GAP : rect.bottom + GAP;
    // Right-align to the trigger, then clamp into the viewport.
    const rightAligned = rect.right - width;
    const left = Math.min(
      Math.max(EDGE, rightAligned),
      Math.max(EDGE, window.innerWidth - width - EDGE)
    );

    setPos({
      top: Math.min(Math.max(EDGE, top), Math.max(EDGE, window.innerHeight - panelHeight - EDGE)),
      left,
    });
  }, [open, width]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        triggerRef.current?.focus();
      }
    };
    // A fixed panel anchored to a moving trigger must close on scroll/resize,
    // otherwise it detaches from its row.
    const onViewportChange = () => close();

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open]);

  return (
    <>
      {trigger({
        ref: triggerRef,
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        },
        "aria-expanded": open,
        "aria-haspopup": "menu",
      })}
      {mounted &&
        open &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label={ariaLabel}
            className="ecm2-org-menu is-portaled"
            style={{
              position: "fixed",
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              width,
              right: "auto",
              // Hide until measured so the panel never flashes in the wrong place.
              visibility: pos ? "visible" : "hidden",
            }}
          >
            {children(close)}
          </div>,
          document.body
        )}
    </>
  );
}
