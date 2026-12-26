"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { VERIFIED_TESTIMONIALS, type VerifiedTestimonial } from "@/data/verifiedTestimonials";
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
    <span className="stc-rev-stars" aria-label={`${safeRating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, idx) => (
        <span
          key={idx}
          className={idx < safeRating ? "stc-rev-star is-filled" : "stc-rev-star"}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </span>
  );
}

export function EcmDesignPartnersSection() {
  const reviews = VERIFIED_TESTIMONIALS;
  const total = reviews.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  if (total === 0) return null;

  const prevIndex = (activeIndex - 1 + total) % total;
  const nextIndex = (activeIndex + 1) % total;

  const goPrev = () => setActiveIndex((i) => (i - 1 + total) % total);
  const goNext = () => setActiveIndex((i) => (i + 1) % total);

  const visibleSlots: Array<{
    item: VerifiedTestimonial;
    index: number;
    position: "left" | "center" | "right";
  }> =
    total === 1
      ? [{ item: reviews[0], index: 0, position: "center" }]
      : [
          { item: reviews[prevIndex], index: prevIndex, position: "left" },
          { item: reviews[activeIndex], index: activeIndex, position: "center" },
          { item: reviews[nextIndex], index: nextIndex, position: "right" },
        ];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || total <= 1) return;
    const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (delta > 40) goPrev();
    else if (delta < -40) goNext();
  };

  return (
    <section
      className="stc-rev-section"
      id="reviews"
      aria-labelledby="stc-reviews-heading"
    >
      <div className="stc-container">
        <div className="stc-rev-canvas">
          <div className="stc-rev-grain" aria-hidden="true" />

          <div className="stc-rev-inner">
            <div className="stc-rev-pill-wrap">
              <h2 id="stc-reviews-heading" className="stc-rev-pill">
                Customer Reviews
              </h2>
            </div>

            <div className="stc-rev-carousel-row">
              <button
                type="button"
                className="stc-rev-side-btn"
                onClick={goPrev}
                aria-label="Previous review"
              >
                <ChevronLeft size={18} strokeWidth={2.2} />
              </button>

              <div
                className="stc-rev-stage"
                role="region"
                aria-roledescription="carousel"
                aria-label="Customer reviews"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {visibleSlots.map(({ item, index, position }) => {
                  const isCenter = position === "center";
                  return (
                    <article
                      key={`${item.id}-${position}`}
                      className={`stc-rev-card is-${position}`}
                      aria-hidden={!isCenter}
                      onClick={!isCenter ? () => setActiveIndex(index) : undefined}
                    >
                      <div className="stc-rev-card-top">
                        <div className="stc-rev-avatar">
                          {item.avatarUrl ? (
                            <Image
                              src={item.avatarUrl}
                              alt={item.authorName}
                              width={62}
                              height={62}
                              unoptimized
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

                      <div className="stc-rev-body">
                        <span className="stc-rev-label">Review</span>
                        <p className="stc-rev-quote">&ldquo;{item.quote}&rdquo;</p>
                      </div>
                    </article>
                  );
                })}
              </div>

              <button
                type="button"
                className="stc-rev-side-btn"
                onClick={goNext}
                aria-label="Next review"
              >
                <ChevronRight size={18} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
