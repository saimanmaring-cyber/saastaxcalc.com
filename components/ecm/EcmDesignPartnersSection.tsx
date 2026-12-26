"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { VERIFIED_TESTIMONIALS } from "@/data/verifiedTestimonials";
import "@/components/ecm/EcmDesignPartnersSection.css";

const AUTO_ADVANCE_MS = 3200;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", callback);
    return () => mq.removeEventListener("change", callback);
  }
  mq.addListener(callback);
  return () => mq.removeListener(callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function shouldPauseForFocus(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement) || typeof target.matches !== "function") {
    return false;
  }
  try {
    return target.matches(":focus-visible");
  } catch {
    return true;
  }
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function StarRating({ rating }: { rating: number }) {
  const safeRating = Math.max(1, Math.min(5, Math.round(rating)));
  return (
    <div className="stc-rev-stars" aria-label={`${safeRating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, idx) => (
        <span
          key={idx}
          className={idx < safeRating ? "stc-rev-star is-filled" : "stc-rev-star"}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </div>
  );
}

export function EcmDesignPartnersSection() {
  const reviews = VERIFIED_TESTIMONIALS;
  const total = reviews.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isFocusPaused, setIsFocusPaused] = useState(false);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );
  const touchStartX = useRef<number | null>(null);
  const isTouchingRef = useRef(false);

  useEffect(() => {
    if (total <= 1 || isHoverPaused || isFocusPaused || prefersReducedMotion) return;

    const timer = window.setTimeout(() => {
      if (!isTouchingRef.current) {
        setActiveIndex((i) => (i + 1) % total);
      }
    }, AUTO_ADVANCE_MS);

    return () => window.clearTimeout(timer);
  }, [activeIndex, isHoverPaused, isFocusPaused, prefersReducedMotion, total]);

  if (total === 0) return null;

  const prevIndex = (activeIndex - 1 + total) % total;
  const nextIndex = (activeIndex + 1) % total;

  const goPrev = () => setActiveIndex((i) => (i - 1 + total) % total);
  const goNext = () => setActiveIndex((i) => (i + 1) % total);

  const handleTouchStart = (e: React.TouchEvent) => {
    isTouchingRef.current = true;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    isTouchingRef.current = false;
    if (touchStartX.current === null || total <= 1) return;
    const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (delta > 32) goPrev();
    else if (delta < -32) goNext();
  };

  const getPosition = (index: number): "center" | "left" | "right" | "hidden" => {
    if (index === activeIndex) return "center";
    if (total > 1 && index === prevIndex) return "left";
    if (total > 1 && index === nextIndex) return "right";
    return "hidden";
  };

  return (
    <section
      className="stc-rev-section"
      id="reviews"
      aria-labelledby="stc-reviews-heading"
    >
      <div className="stc-container">
        <div className="stc-center-head stc-rev-center-head">
          <span className="stc-pill-tag">CUSTOMER REVIEWS</span>
          <h2 id="stc-reviews-heading" className="stc-h2 stc-rev-h2">
            Trusted by finance and compliance teams
          </h2>
        </div>

        <div
          className="stc-rev-stage-row"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setIsHoverPaused(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setIsHoverPaused(false);
          }}
          onFocusCapture={(e) => {
            if (shouldPauseForFocus(e.target)) setIsFocusPaused(true);
          }}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsFocusPaused(false);
            }
          }}
        >
          <button
            type="button"
            className="stc-rev-arrow stc-rev-arrow-prev"
            onClick={goPrev}
            aria-label="Previous review"
          >
            <ChevronLeft size={18} strokeWidth={2} />
          </button>

          <div
            className="stc-rev-stage"
            role="region"
            aria-roledescription="carousel"
            aria-label="Customer reviews"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => {
              isTouchingRef.current = false;
            }}
          >
            {reviews.map((item, index) => {
              const position = getPosition(index);
              const isCenter = position === "center";
              const isSide = position === "left" || position === "right";
              return (
                <article
                  key={item.id}
                  className={`stc-rev-card is-${position}`}
                  aria-hidden={!isCenter}
                  onClick={isSide ? () => setActiveIndex(index) : undefined}
                >
                  <div className="stc-rev-card-top">
                    <div className="stc-rev-avatar">
                      {item.avatarUrl ? (
                        <Image
                          src={item.avatarUrl}
                          alt={item.authorName}
                          width={58}
                          height={58}
                          unoptimized
                          loading="eager"
                        />
                      ) : (
                        <span>{getInitials(item.authorName)}</span>
                      )}
                    </div>
                    <div className="stc-rev-person">
                      <h3>{item.authorName}</h3>
                      <p className="stc-rev-role">
                        {item.authorRole}, {item.companyName}
                      </p>
                      <StarRating rating={item.rating} />
                    </div>
                  </div>

                  <blockquote className="stc-rev-quote">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </article>
              );
            })}
          </div>

          <button
            type="button"
            className="stc-rev-arrow stc-rev-arrow-next"
            onClick={goNext}
            aria-label="Next review"
          >
            <ChevronRight size={18} strokeWidth={2} />
          </button>
        </div>
      </div>
    </section>
  );
}
