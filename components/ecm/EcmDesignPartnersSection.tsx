"use client";

import React, { useState } from "react";
import { ArrowRight, Check, CheckCircle2, Sparkles } from "lucide-react";
import { VERIFIED_TESTIMONIALS } from "@/data/verifiedTestimonials";
import "@/components/ecm/EcmDesignPartnersSection.css";

const VOLUME_OPTIONS = [
  "Under 50 exempt customers",
  "50–250 exempt customers",
  "250+ exempt customers",
  "CPA firm / multiple client entities",
];

export function EcmDesignPartnersSection() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [volume, setVolume] = useState(VOLUME_OPTIONS[0]);
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  const hasQuotes = VERIFIED_TESTIMONIALS.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCompany = company.trim();
    if (!cleanName || !cleanEmail || !cleanCompany) {
      setError("Please fill in your name, work email, and company name.");
      return;
    }

    setBusy(true);
    try {
      const composedMessage = [
        "January Founding Design Partner Application",
        `Company: ${cleanCompany}`,
        `Exempt customer volume: ${volume}`,
        notes.trim() ? `Notes: ${notes.trim()}` : "Notes: Interested in joining the January cohort.",
      ].join("\n");

      const res = await fetch("/api/contact/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          company: cleanCompany,
          topic: "January Founding Design Partner Application",
          message: composedMessage,
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        ticketId?: string;
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not submit your application right now. Please try again.");
        return;
      }
      setSubmittedTicket(data.ticketId || "RECEIVED");
    } catch {
      setError("Network error while sending your application. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="stc-partners-section"
      id="design-partners"
      aria-labelledby="stc-partners-heading"
    >
      <div className="stc-container">
        {hasQuotes ? (
          <div className="stc-testimonials-wrap">
            <div className="stc-center-head stc-center-head--wide">
              <span className="stc-pill-tag">CUSTOMER STORIES</span>
              <h2 id="stc-partners-heading" className="stc-h2">
                Trusted by B2B SaaS finance teams and CPAs
              </h2>
            </div>

            <div className="stc-testimonials-grid">
              {VERIFIED_TESTIMONIALS.map((item) => (
                <figure key={item.id} className="stc-testimonial-card">
                  {item.highlightMetric && (
                    <span className="stc-testimonial-metric">{item.highlightMetric}</span>
                  )}
                  <blockquote className="stc-testimonial-quote">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                  <figcaption className="stc-testimonial-author">
                    <strong>{item.authorName}</strong>
                    <span>
                      {item.authorRole}, {item.companyName}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        ) : (
          <div className="stc-partners-card">
            <div className="stc-partners-copy">
              <span className="stc-partners-badge">
                <Sparkles size={13} /> January Cohort · 5 Spots Open
              </span>
              <h2 id="stc-partners-heading" className="stc-partners-h2">
                Join our January Founding Design Partner cohort
              </h2>
              <p className="stc-partners-lead">
                We&apos;re onboarding 3 to 5 B2B SaaS finance teams and CPA firms preparing for
                2027 sales tax rules. Rather than filling this page with made-up testimonials,
                we&apos;d rather help clean up your certificate backlog and earn a real quote.
              </p>

              <ul className="stc-partners-perks">
                <li>
                  <span className="stc-partners-check" aria-hidden="true">
                    <Check size={13} strokeWidth={2.6} />
                  </span>
                  <div>
                    <strong>90 days free on Growth or CPA &amp; Firm</strong>
                    <span>Full access to 50-state eSign, renewal alerts, and Audit ZIP exports.</span>
                  </div>
                </li>
                <li>
                  <span className="stc-partners-check" aria-hidden="true">
                    <Check size={13} strokeWidth={2.6} />
                  </span>
                  <div>
                    <strong>Hands-on onboarding &amp; backlog import</strong>
                    <span>We help import your current exempt customer list and set up your first batch.</span>
                  </div>
                </li>
                <li>
                  <span className="stc-partners-check" aria-hidden="true">
                    <Check size={13} strokeWidth={2.6} />
                  </span>
                  <div>
                    <strong>Direct founder line &amp; roadmap input</strong>
                    <span>Share candid feedback — and if you love it, a short named quote for this page.</span>
                  </div>
                </li>
              </ul>
            </div>

            <div className="stc-partners-form-shell">
              {submittedTicket ? (
                <div className="stc-partners-success" role="status">
                  <div className="stc-partners-success-ico" aria-hidden="true">
                    <CheckCircle2 size={24} />
                  </div>
                  <h3>Application received</h3>
                  <p>
                    Thanks, <strong>{name.trim() || "friend"}</strong>. We&apos;ve logged your
                    request (ref <strong>{submittedTicket}</strong>) and sent a confirmation to{" "}
                    <strong>{email.trim()}</strong>. We&apos;ll reply within one business day to
                    schedule your onboarding.
                  </p>
                </div>
              ) : (
                <form className="stc-partners-form" onSubmit={handleSubmit}>
                  <div className="stc-partners-form-head">
                    <h3>Apply for a January spot</h3>
                    <p>Takes 30 seconds · No credit card or long-term commitment.</p>
                  </div>

                  {/* Honeypot field for bot filtering */}
                  <input
                    type="text"
                    name="website"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px" }}
                  />

                  <div className="stc-partners-field-row">
                    <div className="stc-partners-field">
                      <label htmlFor="dp-name">Your name</label>
                      <input
                        id="dp-name"
                        type="text"
                        placeholder="Jordan Lee"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        disabled={busy}
                      />
                    </div>
                    <div className="stc-partners-field">
                      <label htmlFor="dp-email">Work email</label>
                      <input
                        id="dp-email"
                        type="email"
                        placeholder="jordan@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        disabled={busy}
                      />
                    </div>
                  </div>

                  <div className="stc-partners-field-row">
                    <div className="stc-partners-field">
                      <label htmlFor="dp-company">Company or firm</label>
                      <input
                        id="dp-company"
                        type="text"
                        placeholder="Acme Cloud Inc."
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        required
                        disabled={busy}
                      />
                    </div>
                    <div className="stc-partners-field">
                      <label htmlFor="dp-volume">Exempt customer volume</label>
                      <select
                        id="dp-volume"
                        value={volume}
                        onChange={(e) => setVolume(e.target.value)}
                        disabled={busy}
                      >
                        {VOLUME_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="stc-partners-field">
                    <label htmlFor="dp-notes">
                      What are you looking to clean up? <span className="is-opt">(Optional)</span>
                    </label>
                    <input
                      id="dp-notes"
                      type="text"
                      placeholder="e.g. Stripe Tax exempt customers, CA/CO 2027 prep, renewal tracking"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      disabled={busy}
                    />
                  </div>

                  {error && (
                    <div className="stc-partners-error" role="alert">
                      {error}
                    </div>
                  )}

                  <button type="submit" className="stc-partners-submit" disabled={busy}>
                    {busy ? "Sending application…" : "Apply for Founding Partner Spot"}{" "}
                    <ArrowRight size={14} />
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
