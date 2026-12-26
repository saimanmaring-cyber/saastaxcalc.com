"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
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

  const goPrev = () => setActiveIndex((i) => (i - 1 + total) % total);
  const goNext = () => setActiveIndex((i) => (i + 1) % total);

  if (total === 0) {
    return (
      <section
        className="stc-rev-section"
        id="design-partners"
        aria-labelledby="stc-partners-heading"
      >
        <div className="stc-container">
          <div className="stc-rev-canvas stc-rev-canvas--compact">
            <div className="stc-rev-grain" aria-hidden="true" />
            <div className="stc-rev-inner stc-rev-invite">
              <div className="stc-rev-invite-copy">
                <h2 id="stc-partners-heading" className="stc-rev-title">
                  January founding partners (5 spots)
                </h2>
                <p className="stc-rev-sub">
                  We don&apos;t publish fake reviews. Join our January cohort for 90 days free on
                  Growth or CPA &amp; Firm with hands-on backlog import, and share a real review if
                  we earn it.
                </p>
              </div>
              <div className="stc-rev-invite-actions">
                <Link
                  href="/contact/?topic=January%20Founding%20Partner"
                  className="stc-rev-btn-gold"
                >
                  Apply for a spot
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const prevIndex = (activeIndex - 1 + total) % total;
  const nextIndex = (activeIndex + 1) % total;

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
            <div className="stc-rev-head">
              <div>
                <h2 id="stc-reviews-heading" className="stc-rev-title">
                  What finance teams say
                </h2>
                <p className="stc-rev-sub">
                  Verified customer reviews from B2B SaaS finance and CPA teams.
                </p>
              </div>

              {total > 1 && (
                <div className="stc-rev-nav" aria-label="Review slider controls">
                  <span className="stc-rev-counter">
                    {activeIndex + 1} / {total}
                  </span>
                  <button
                    type="button"
                    className="stc-rev-nav-btn"
                    onClick={goPrev}
                    aria-label="Previous review"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    className="stc-rev-nav-btn"
                    onClick={goNext}
                    aria-label="Next review"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>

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
                            width={52}
                            height={52}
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

                    <p className="stc-rev-quote">&ldquo;{item.quote}&rdquo;</p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
