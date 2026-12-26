"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { VERIFIED_TESTIMONIALS } from "@/data/verifiedTestimonials";
import "@/components/ecm/EcmDesignPartnersSection.css";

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
  const [visibleCount, setVisibleCount] = useState(3);
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const updateVisible = () => {
      if (window.innerWidth <= 640) setVisibleCount(1);
      else if (window.innerWidth <= 900) setVisibleCount(2);
      else setVisibleCount(3);
    };
    updateVisible();
    window.addEventListener("resize", updateVisible);
    return () => window.removeEventListener("resize", updateVisible);
  }, []);

  if (total === 0) return null;

  const maxIndex = Math.max(0, total - visibleCount);
  const safeIndex = Math.min(index, maxIndex);

  const goPrev = () => {
    setIndex((cur) => (cur <= 0 ? maxIndex : cur - 1));
  };

  const goNext = () => {
    setIndex((cur) => (cur >= maxIndex ? 0 : cur + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || maxIndex === 0) return;
    const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (delta > 40) goPrev();
    else if (delta < -40) goNext();
  };

  const formatNum = (n: number) => String(n).padStart(2, "0");

  return (
    <section
      className="stc-rev-section"
      id="reviews"
      aria-labelledby="stc-reviews-heading"
    >
      <div className="stc-container">
        <div className="stc-rev-topbar">
          <div className="stc-rev-heading-group">
            <span className="stc-pill-tag">CUSTOMER REVIEWS</span>
            <h2 id="stc-reviews-heading" className="stc-h2 stc-rev-h2">
              Trusted by finance and compliance teams
            </h2>
          </div>

          <div className="stc-rev-controls" aria-label="Review slider navigation">
            <span className="stc-rev-counter" aria-live="polite">
              {formatNum(safeIndex + 1)} / {formatNum(maxIndex + 1)}
            </span>
            <div className="stc-rev-btn-group">
              <button
                type="button"
                className="stc-rev-arrow"
                onClick={goPrev}
                aria-label="Previous review"
              >
                <ChevronLeft size={17} strokeWidth={2} />
              </button>
              <button
                type="button"
                className="stc-rev-arrow"
                onClick={goNext}
                aria-label="Next review"
              >
                <ChevronRight size={17} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>

        <div
          className="stc-rev-viewport"
          role="region"
          aria-roledescription="carousel"
          aria-label="Customer reviews"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div
            className="stc-rev-track"
            style={
              {
                "--stc-rev-visible": visibleCount,
                "--stc-rev-index": safeIndex,
              } as React.CSSProperties
            }
          >
            {reviews.map((item) => (
              <div key={item.id} className="stc-rev-slide">
                <figure className="stc-rev-card">
                  <div className="stc-rev-card-body">
                    <StarRating rating={item.rating} />
                    <blockquote className="stc-rev-quote">
                      &ldquo;{item.quote}&rdquo;
                    </blockquote>
                  </div>

                  <figcaption className="stc-rev-author">
                    <div className="stc-rev-avatar">
                      {item.avatarUrl ? (
                        <Image
                          src={item.avatarUrl}
                          alt={item.authorName}
                          width={40}
                          height={40}
                          unoptimized
                        />
                      ) : (
                        <span>{getInitials(item.authorName)}</span>
                      )}
                    </div>
                    <div className="stc-rev-author-meta">
                      <span className="stc-rev-name">{item.authorName}</span>
                      <span className="stc-rev-role">
                        {item.authorRole}, {item.companyName}
                      </span>
                    </div>
                  </figcaption>
                </figure>
              </div>
            ))}
          </div>
        </div>

        <div className="stc-rev-progress" aria-hidden="true">
          <div
            className="stc-rev-progress-fill"
            style={{
              width: `${((safeIndex + 1) / (maxIndex + 1)) * 100}%`,
            }}
          />
        </div>
      </div>
    </section>
  );
}
