"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileSearch,
  FolderArchive,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import "./ManagedIntake.css";

type ServiceKey = "scan" | "managed";

interface DeliverableItem {
  icon: typeof FileSearch;
  text: string;
}

interface ServiceDef {
  key: ServiceKey;
  topic: string;
  name: string;
  price: string;
  cadence: string;
  summary: string;
  deliverables: DeliverableItem[];
  nextSteps: string[];
  turnaround: string;
  checkoutUrl: string;
  ctaLabel: string;
}

const SERVICES: Record<ServiceKey, ServiceDef> = {
  scan: {
    key: "scan",
    topic: "Managed Service: Audit-Risk Scan ($299 one-time)",
    name: "Audit-Risk Scan",
    price: "$299",
    cadence: "one-time",
    summary:
      "We review your exempt customer list and existing certificate files, then send back a plain-English report showing what's missing, expired, or mismatched.",
    deliverables: [
      {
        icon: FileSearch,
        text: "Line-by-line review for missing, expired, or incomplete certificates",
      },
      {
        icon: MapPin,
        text: "State mismatch check, including 2027 CA SB 122 and CO HB 26-1223 rules",
      },
      {
        icon: ShieldCheck,
        text: "Cleanup checklist ordered by which gaps carry the highest risk",
      },
      {
        icon: FolderArchive,
        text: "Summary report you can share directly with your CPA",
      },
    ],
    nextSteps: [
      "Send your rough customer count and states here.",
      "We confirm your scope within 1 business day and email a private upload link.",
      "You get your gap report and prioritized cleanup list.",
    ],
    turnaround: "We reply within 1 business day.",
    checkoutUrl: "https://checkout.dodopayments.com/buy/pdt_0NuqNcFnxb7lyyVYsZZqv",
    ctaLabel: "Request Audit-Risk Scan",
  },
  managed: {
    key: "managed",
    topic: "Managed Service: Managed Certificate Service ($399/mo)",
    name: "Managed Certificate Service",
    price: "$399",
    cadence: "per month",
    summary:
      "We run certificate collection, buyer follow-ups, completeness checks, and renewal tracking for you, keeping your state folders organized for review.",
    deliverables: [
      {
        icon: Mail,
        text: "Direct upload links sent to your buyers with polite follow-ups",
      },
      {
        icon: FileSearch,
        text: "Human review for flagged, handwritten, or incomplete forms",
      },
      {
        icon: CalendarClock,
        text: "Renewal reminders at 60, 30, and 7 days across all 50 US states",
      },
      {
        icon: FolderArchive,
        text: "State-sorted certificate folders and downloadable review ZIPs",
      },
      {
        icon: Users,
        text: "Read-only workspace access for your finance team and CPA",
      },
    ],
    nextSteps: [
      "Share your rough volume and states on this form.",
      "We reply within 1 business day with a clear scope and private upload link.",
      "We start chasing missing forms and organizing your state folders.",
    ],
    turnaround: "We reply within 1 business day.",
    checkoutUrl: "https://checkout.dodopayments.com/buy/pdt_0NuqNcII40JALvRJwdoFp",
    ctaLabel: "Request managed cleanup",
  },
};

const CUSTOMER_RANGES = [
  "Under 25 exempt customers",
  "25 to 100 exempt customers",
  "100 to 250 exempt customers",
  "More than 250 exempt customers",
];

const STATE_RANGES = [
  "1 to 3 states (for example, CA or CO)",
  "4 to 10 states",
  "11 to 25 states",
  "All 50 states or unsure",
];

const FAQS = [
  {
    q: "Should I upload certificate PDFs on this page?",
    a: "No. Please don't send tax documents through a public form. Once we confirm your scope, we send you a private, encrypted upload link.",
  },
  {
    q: "Do I have to pay today to request a quote?",
    a: "No. Sending this form is free and doesn't require a card. After you submit, you can wait for our reply or pay right away through Dodo Payments if your volume fits a standard plan.",
  },
  {
    q: "What if we have more than 250 exempt customers?",
    a: "Pick the largest range on the form and add a rough number in the notes box. We'll send a flat quote before any billing starts.",
  },
  {
    q: "Can we manage certificates ourselves instead?",
    a: "Yes. If you'd rather handle collection in-house, start a 14-day free self-serve trial from our pricing page.",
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
      setError("Enter your name, work email, and company name to continue.");
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("That email address doesn't look right. Check it and try again.");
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
          "We couldn't send your request right now. Try again or email support@saastaxcalc.com."
      );
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mi-page">
      <div className="mi-wrap">
        <nav aria-label="Breadcrumb" className="mi-breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/pricing/">Pricing</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Managed Services</span>
        </nav>

        <header className="mi-header">
          <h1>Hand off your exemption certificate backlog</h1>
          <p className="mi-lede">
            Pick a one-time review or ongoing monthly help. Share your rough customer
            count and states below, and we'll reply within one business day with a
            confirmed scope and private upload link.
          </p>
        </header>

        <div className="mi-grid">
          {/* Left column: Integrated picker + Intake form */}
          <div className="mi-card">
            {submittedTicket ? (
              <div>
                <div className="mi-success-icon" aria-hidden="true">
                  <CheckCircle2 size={24} strokeWidth={2.2} />
                </div>
                <h2 className="mi-card-title">We received your request</h2>
                <div className="mi-ticket-pill">Reference {submittedTicket}</div>
                <p className="mi-card-sub">
                  A confirmation email is on its way to <strong>{email}</strong>. We'll
                  review your details for the {service.name} and reply within one
                  business day with your private upload link.
                </p>

                <div className="mi-pay-box">
                  <h3>Ready to start right away?</h3>
                  <p>
                    If your volume fits a standard plan, you can pay through Dodo
                    Payments now. Otherwise, wait for our reply first—nothing is billed
                    until we confirm your scope.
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

                <div style={{ marginTop: 16 }}>
                  <Link href="/pricing/" className="mi-btn-outline">
                    Back to pricing
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <span className="mi-picker-label">Choose a service</span>
                <div
                  className="mi-switcher"
                  role="tablist"
                  aria-label="Select managed service"
                >
                  {(["scan", "managed"] as ServiceKey[]).map((key) => {
                    const item = SERVICES[key];
                    const isActive = selected === key;
                    const TabIcon = key === "scan" ? FileSearch : CalendarClock;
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
                        <span className="mi-tab-top">
                          <TabIcon size={15} strokeWidth={2.1} className="mi-tab-icon" />
                          <span>{key === "scan" ? "Audit-Risk Scan" : "Managed Service"}</span>
                        </span>
                        <span className="mi-tab-price">
                          {item.price} {item.cadence}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mi-card-head">
                  <h2 className="mi-card-title">Tell us about your scope</h2>
                  <p className="mi-card-sub">
                    No card required. Please skip attaching PDFs here; we send a private
                    link after you submit.
                  </p>
                </div>

                <div className="mi-form-grid">
                  <div className="mi-field">
                    <label htmlFor="mi-name">Full name</label>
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
                    <label htmlFor="mi-email">Work email</label>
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
                    <label htmlFor="mi-company">Company name</label>
                    <input
                      id="mi-company"
                      name="company"
                      type="text"
                      autoComplete="organization"
                      placeholder="Your company name"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mi-field">
                    <label htmlFor="mi-customers">Exempt customers</label>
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
                    <label htmlFor="mi-states">US states tracked</label>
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
                    <label htmlFor="mi-notes">
                      Timeline or notes <span className="mi-field-hint">(optional)</span>
                    </label>
                    <textarea
                      id="mi-notes"
                      name="notes"
                      placeholder="Preparing for January 1 California or Colorado rules, an upcoming review, or cleaning up old spreadsheets."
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
                    <AlertCircle size={17} strokeWidth={2.1} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{error}</span>
                  </div>
                ) : null}

                <div className="mi-submit-row">
                  <button type="submit" className="mi-btn-primary" disabled={submitting}>
                    <span>{submitting ? "Sending request..." : service.ctaLabel}</span>
                    <ArrowRight size={16} strokeWidth={2.2} />
                  </button>
                  <p className="mi-note">
                    {service.turnaround} Prefer email? Write to{" "}
                    <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>.
                  </p>
                </div>
              </form>
            )}
          </div>

          {/* Right column: Calm sage-cream scope brief */}
          <aside className="mi-summary" aria-label={`${service.name} details`}>
            <div className="mi-summary-top">
              <h2>{service.name}</h2>
              <div className="mi-summary-price">
                <span className="mi-summary-amount">{service.price}</span>
                <span className="mi-summary-cadence">{service.cadence}</span>
              </div>
            </div>

            <p className="mi-summary-desc">{service.summary}</p>

            <p className="mi-section-label">What's included</p>
            <ul className="mi-checklist">
              {service.deliverables.map(({ icon: Icon, text }) => (
                <li key={text}>
                  <Icon size={16} strokeWidth={2} className="mi-list-icon" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>

            <div className="mi-steps">
              <p className="mi-section-label">What happens next</p>
              <ol className="mi-step-list">
                {service.nextSteps.map((step, i) => (
                  <li key={step}>
                    <span className="mi-step-num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mi-security-box">
              <Lock size={15} strokeWidth={2.1} className="mi-security-icon" />
              <span>
                Keep tax IDs and buyer PDFs off this public form. You'll receive a
                private encrypted upload link after kickoff.
              </span>
            </div>
          </aside>
        </div>

        <section className="mi-faq" aria-label="Common questions">
          <h2>Common questions</h2>
          <div className="mi-faq-list">
            {FAQS.map((faq) => (
              <details key={faq.q} className="mi-faq-item">
                <summary className="mi-faq-summary">
                  <span>{faq.q}</span>
                  <ChevronDown size={17} strokeWidth={2} className="mi-faq-chevron" />
                </summary>
                <p className="mi-faq-answer">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
