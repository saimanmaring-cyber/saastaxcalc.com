"use client";

import React from "react";
import EmailCapture from "@/components/marketing/EmailCapture";

/**
 * Blog-article placement of the checklist capture.
 * Thin wrapper so every post keeps one consistent block under the table of contents.
 */
export default function BlogEmailCapture({ slug }: { slug?: string }) {
  return (
    <EmailCapture
      source={`blog:${slug || "index"}`}
      idPrefix={`bec-${slug || "index"}`}
      eyebrow="Free · 2-minute read"
      heading="Get the 2027 CA & CO deadline checklist"
      body="Six things to finish before your January invoices go out, plus the 50-state exemption certificate playbook. No sales call, no card."
      cta="Send me the checklist"
    />
  );
}
