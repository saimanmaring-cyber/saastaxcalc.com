"use client";

import React, { useState } from "react";

export interface FaqItem {
  q: string;
  a: string;
}

interface FaqAccordionProps {
  items: FaqItem[];
}

export default function FaqAccordion({ items }: FaqAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div
      className="faq-band"
      style={{
        margin: "8px -10px 0",
        padding: "4px 10px",
        background: "#F7FAFE",
        borderTop: "1px solid #C2CEDE",
        borderBottom: "1px solid #C2CEDE",
      }}
    >
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div className="faq-item" key={item.q}>
            <button
              type="button"
              className="faq-q"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
            >
              <span>{item.q}</span>
              <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
            </button>
            {isOpen && <p className="faq-a">{item.a}</p>}
          </div>
        );
      })}
    </div>
  );
}
