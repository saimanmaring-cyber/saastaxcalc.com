"use client";

import React, { useState } from "react";

type Status = "idle" | "loading" | "done" | "error";

export interface EmailCaptureProps {
  /** Where the signup came from — stored on the Resend contact and sent to GA4. */
  source: string;
  heading?: string;
  body?: string;
  cta?: string;
  /** Short label above the heading. Set to "" to hide it. */
  eyebrow?: string;
  /** Unique-ish string for the input id, so several blocks can share a page. */
  idPrefix?: string;
  /** Visual density. "panel" is the wider landing-page variant. */
  variant?: "inline" | "panel";
}

const DEFAULTS = {
  eyebrow: "Free · 2-minute read",
  heading: "Get the 2027 CA & CO deadline checklist",
  body:
    "Six things to finish before your January invoices go out, plus the 50-state exemption certificate guide. No sales call, no card.",
  cta: "Send me the checklist",
};

export default function EmailCapture({
  source,
  heading = DEFAULTS.heading,
  body = DEFAULTS.body,
  cta = DEFAULTS.cta,
  eyebrow = DEFAULTS.eyebrow,
  idPrefix = "ec",
  variant = "inline",
}: EmailCaptureProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const isPanel = variant === "panel";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setStatus("error");
      setMessage("Please enter a valid work email address.");
      return;
    }

    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/subscribe/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, source }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Something went wrong. Please try again.");
      }
      setStatus("done");
      setMessage("Check your inbox — the 2027 deadline checklist is on its way.");
      const gtag = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
      gtag?.("event", "readiness_submit", {
        source: "email_capture",
        placement: source,
      });
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <div
      role="region"
      aria-label="2027 deadline checklist signup"
      className={`st-ec-card${isPanel ? " st-ec-card--panel" : ""}`}
    >
      {eyebrow ? <div className="st-ec-eyebrow">{eyebrow}</div> : null}

      <div className="st-ec-heading">{heading}</div>

      <p className="st-ec-body">{body}</p>

      {status === "done" ? (
        <p role="status" className="st-ec-done">
          {message}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="st-ec-form">
          <label htmlFor={`${idPrefix}-email`} style={{ position: "absolute", left: "-9999px" }}>
            Work email
          </label>
          <input
            id={`${idPrefix}-email`}
            type="email"
            name="email"
            required
            autoComplete="email"
            inputMode="email"
            enterKeyHint="send"
            placeholder="you@company.com"
            value={email}
            onChange={(ev) => {
              setEmail(ev.target.value);
              if (status === "error") setStatus("idle");
            }}
            className="st-ec-input"
          />
          <button type="submit" disabled={status === "loading"} className="st-ec-submit">
            {status === "loading" ? "Sending…" : cta}
          </button>
        </form>
      )}

      {status === "error" && message ? (
        <p role="alert" className="st-ec-error">
          {message}
        </p>
      ) : null}

      <p className="st-ec-foot">
        We email the checklist and occasional 2027 deadline updates. Unsubscribe any time.{" "}
        <a href="/privacy-policy/">Privacy policy</a>.
      </p>
    </div>
  );
}
