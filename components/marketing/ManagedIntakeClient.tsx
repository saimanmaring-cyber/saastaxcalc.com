"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import "./ManagedIntake.css";

type ServiceKey = "scan" | "managed";

interface ServiceDef {
  key: ServiceKey;
  topic: string;
  badge: string;
  name: string;
  price: string;
  cadence: string;
  summary: string;
  deliverables: string[];
  turnaround: string;
  checkoutUrl: string;
  ctaLabel: string;
}

const SERVICES: Record<ServiceKey, ServiceDef> = {
  scan: {
    key: "scan",
    topic: "Managed Service: Audit-Risk Scan ($299 one-time)",
    badge: "One-Time Review",
    name: "Audit-Risk Scan",
    price: "$299",
    cadence: "one-time",
    summary:
      "Send your exempt customer list and existing certificate files through a private upload link. We identify missing forms, expired permits, and state mismatches.",
    deliverables: [
      "Line-by-line review of missing, expired, and incomplete certificates",
      "State-by-state mismatch check (including 2027 CA SB 122 & CO HB 26-1223)",
      "Prioritized cleanup checklist sorted by audit risk",
      "Clear gap report delivered to your inbox and ready for your CPA",
    ],
    turnaround: "Scope confirmed within 1 business day.",
    checkoutUrl: "https://checkout.dodopayments.com/buy/pdt_0NuqNcFnxb7lyyVYsZZqv",
    ctaLabel: "Request Audit-Risk Scan",
  },
  managed: {
    key: "managed",
    topic: "Managed Service: Managed Certificate Service ($399/mo)",
    badge: "Ongoing Service",
    name: "Managed Certificate Service",
    price: "$399",
    cadence: "/ month",
    summary:
      "Hands-off collection, buyer follow-ups, completeness reviews, renewal tracking, and state-sorted audit folders — plus read-only workspace access for your team and CPA.",
    deliverables: [
      "Private zero-login buyer upload links and polite follow-up outreach",
      "Manual completeness review on flagged or handwritten certificates",
      "Automated 60 / 30 / 7-day renewal tracking across all 50 US states",
      "State-sorted certificate folders and audit defense ZIP exports",
      "Read-only workspace access for your finance team and CPA",
    ],
    turnaround: "Kickoff reply within 1 business day.",
    checkoutUrl: "https://checkout.dodopayments.com/buy/pdt_0NuqNcII40JALvRJwdoFp",
    ctaLabel: "Request Managed Cleanup",
  },
};

const CUSTOMER_RANGES = [
  "Under 25 exempt customers",
  "25 – 100 exempt customers",
  "100 – 250 exempt customers",
  "250+ exempt customers",
];

const STATE_RANGES = [
  "1 – 3 states (e.g. CA / CO)",
  "4 – 10 states",
  "11 – 25 states",
  "All 50 US states / unsure",
];

const FAQS = [
  {
    q: "Should I upload customer certificate PDFs on this form?",
    a: "No. Never send sensitive tax documents through a public form. Once we confirm your scope, we send a private encrypted upload link directly to your workspace.",
  },
  {
    q: "Do I have to pay right away to request a scan or managed cleanup?",
    a: "No. Requesting scope is free and requires no credit card. After you submit, you can either wait for our 1-business-day confirmation or lock in your slot immediately via Dodo Payments.",
  },
  {
    q: "What if we have more than 250 exempt customers?",
    a: "Let us know your approximate count above. We'll review your volume and send a fair flat quote before any billing starts.",
  },
  {
    q: "How does this relate to the 14-day self-serve free trial?",
    a: "If you prefer to manage certificates yourself, you can still start a 14-day free trial with no credit card required from the pricing page.",
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ManagedIntakeClient() {
  const searchParams = useSearchParams();
  const initialParam = (searchParams.get("service") || "").toLowerCase();
  const [selected, setSelected] = useState<ServiceKey>(
    initialParam === "managed" ? "managed" : "scan"
  );

  useEffect(() => {
    const param = (searchParams.get("service") || "").toLowerCase();
    if (param === "managed" || param === "scan") {
      setSelected(param);
    }
  }, [searchParams]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [customerCount, setCustomerCount] = useState(CUSTOMER_RANGES[1]);
  const [stateCount, setStateCount] = useState(STATE_RANGES[0]);
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  const service = SERVICES[selected];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCompany = company.trim();

    if (!trimmedName || !trimmedEmail || !trimmedCompany) {
      setError("Please fill in your name, work email, and company name.");
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("Please enter a valid work email address.");
      return;
    }

    const structuredMessage = [
      `Service requested: ${service.name} (${service.price} ${service.cadence})`,
      `Company: ${trimmedCompany}`,
      `Approx. exempt customers: ${customerCount}`,
      `Tracked states: ${stateCount}`,
      notes.trim() ? `Notes / timeline:\n${notes.trim()}` : "Notes / timeline: None provided",
    ].join("\n");

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          company: trimmedCompany,
          topic: service.topic,
          message: structuredMessage,
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        ticketId?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        setSubmittedTicket(data.ticketId || "RECEIVED");
        return;
      }
      setError(
        data.error ||
          "We could not submit your request right now. Please try again or email support@saastaxcalc.com."
      );
    } catch {
      setError("Network error while sending your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mi-page">
      <div className="mi-wrap">
        <nav aria-label="Breadcrumb" className="mi-breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">›</span>
          <Link href="/pricing/">Pricing</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Managed Services</span>
        </nav>

        <header className="mi-header">
          <span className="mi-eyebrow">
            <ShieldCheck size={14} strokeWidth={2.2} />
            Done-For-You Compliance Intake
          </span>
          <h1>Get your exemption certificates reviewed and handled for you</h1>
          <p className="mi-lede">
            Choose a one-time audit-risk scan or ongoing managed service. Tell us
            your rough customer count and states — we reply within 1 business day
            with a confirmed scope and private upload link.
          </p>
        </header>

        <div className="mi-switcher" role="tablist" aria-label="Select managed service">
          {(["scan", "managed"] as ServiceKey[]).map((key) => {
            const item = SERVICES[key];
            const isActive = selected === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`mi-tab${isActive ? " is-active" : ""}`}
                onClick={() => {
                  setSelected(key);
                  setSubmittedTicket(null);
                  setError(null);
                }}
              >
                <span className="mi-tab-title">{item.name}</span>
                <span className="mi-tab-price">
                  {item.price} {item.cadence}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mi-grid">
          {/* Left column: Form or Confirmation */}
          <div className="mi-card">
            {submittedTicket ? (
              <div>
                <div className="mi-success-icon" aria-hidden="true">
                  <CheckCircle2 size={26} strokeWidth={2.2} />
                </div>
                <h2 className="mi-card-title">Request received for {service.name}</h2>
                <div className="mi-ticket-pill">Reference: {submittedTicket}</div>
                <p className="mi-card-sub" style={{ marginBottom: 14 }}>
                  We sent a confirmation email to <strong>{email}</strong>. Our team
                  will review your scope and reply within 1 business day with your
                  private, encrypted upload link.
                </p>

                <div className="mi-pay-box">
                  <h3>Want to lock in your slot right now?</h3>
                  <p>
                    If your volume matches a standard scope, you can complete payment
                    securely via Dodo Payments now. Otherwise, simply wait for our
                    reply first — no payment is required until we confirm.
                  </p>
                  <a
                    href={service.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mi-btn-gold"
                  >
                    <span>
                      Pay {service.price} {service.cadence} via Dodo Payments
                    </span>
                    <ExternalLink size={15} strokeWidth={2.2} />
                  </a>
                </div>

                <div style={{ marginTop: 14 }}>
                  <Link href="/pricing/" className="mi-btn-outline">
                    Back to Pricing
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <h2 className="mi-card-title">{service.ctaLabel}</h2>
                <p className="mi-card-sub">
                  No credit card required to request scope. Do not attach PDFs here —
                  we send a private encrypted link after kickoff.
                </p>

                <div className="mi-form-grid">
                  <div className="mi-field">
                    <label htmlFor="mi-name">Full name *</label>
                    <input
                      id="mi-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      placeholder="Jordan Lee"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mi-field">
                    <label htmlFor="mi-email">Work email *</label>
                    <input
                      id="mi-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="finance@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mi-field is-full">
                    <label htmlFor="mi-company">Company name *</label>
                    <input
                      id="mi-company"
                      name="company"
                      type="text"
                      autoComplete="organization"
                      placeholder="Acme Cloud SaaS Inc."
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mi-field">
                    <label htmlFor="mi-customers">Approx. exempt customers</label>
                    <select
                      id="mi-customers"
                      name="customerCount"
                      value={customerCount}
                      onChange={(e) => setCustomerCount(e.target.value)}
                    >
                      {CUSTOMER_RANGES.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mi-field">
                    <label htmlFor="mi-states">Tracked US states</label>
                    <select
                      id="mi-states"
                      name="stateCount"
                      value={stateCount}
                      onChange={(e) => setStateCount(e.target.value)}
                    >
                      {STATE_RANGES.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mi-field is-full">
                    <label htmlFor="mi-notes">Timeline or notes (optional)</label>
                    <textarea
                      id="mi-notes"
                      name="notes"
                      placeholder="e.g., Preparing for Jan 1, 2027 CA/CO changes, upcoming audit, or moving off spreadsheets."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>

                  {/* Honeypot field */}
                  <div className="mi-honeypot" aria-hidden="true">
                    <label htmlFor="mi-website">Website</label>
                    <input
                      id="mi-website"
                      name="website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                    />
                  </div>
                </div>

                {error ? (
                  <div className="mi-error" role="alert">
                    {error}
                  </div>
                ) : null}

                <div className="mi-submit-row">
                  <button type="submit" className="mi-btn-primary" disabled={submitting}>
                    <span>
                      {submitting ? "Sending request..." : service.ctaLabel}
                    </span>
                    <ArrowRight size={16} strokeWidth={2.2} />
                  </button>
                  <p className="mi-note">
                    {service.turnaround} Prefer email? Reach{" "}
                    <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>.
                  </p>
                </div>
              </form>
            )}
          </div>

          {/* Right column: Selected Service Summary */}
          <aside className="mi-summary" aria-label={`${service.name} deliverables`}>
            <span className="mi-summary-badge">{service.badge}</span>
            <h2>{service.name}</h2>
            <div className="mi-summary-price">
              {service.price} <span>{service.cadence}</span>
            </div>
            <p className="mi-summary-desc">{service.summary}</p>

            <ul className="mi-checklist">
              {service.deliverables.map((item) => (
                <li key={item}>
                  <CheckCircle2 size={17} strokeWidth={2.2} className="mi-check-icon" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <hr className="mi-divider" />

            <div className="mi-security-box">
              <Clock size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2, color: "#f6d56b" }} />
              <span>
                <strong>Confidential handling:</strong> We never ask you to paste
                tax IDs or upload certificate PDFs on a public form. You receive a
                private encrypted upload link after kickoff.
              </span>
            </div>
          </aside>
        </div>

        <section className="mi-faq" aria-label="Frequently asked questions">
          <h2>Common questions</h2>
          <div className="mi-faq-list">
            {FAQS.map((faq) => (
              <div key={faq.q} className="mi-faq-item">
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
