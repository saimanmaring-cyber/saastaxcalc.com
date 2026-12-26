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
  FileSearch,
  FolderArchive,
  Loader2,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { openDodoOverlayCheckout, preloadDodoOverlaySdk } from "@/lib/billing/dodoOverlay";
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
  paidSteps: string[];
  turnaround: string;
  ctaLabel: string;
  payCtaLabel: string;
}

const SERVICES: Record<ServiceKey, ServiceDef> = {
  scan: {
    key: "scan",
    topic: "Managed Service: Audit-Risk Scan ($299 one-time)",
    name: "Audit-Risk Scan",
    price: "$299",
    cadence: "one-time",
    summary:
      "We go through your exempt customer list and existing certificate files, then send back a clear report showing every missing, expired, or mismatched form.",
    deliverables: [
      {
        icon: FileSearch,
        text: "Line-by-line check for missing, expired, or incomplete certificates",
      },
      {
        icon: MapPin,
        text: "State rule review, including 2027 California SB 122 and Colorado HB 26-1223",
      },
      {
        icon: ShieldCheck,
        text: "Ordered cleanup list showing which gaps to fix first",
      },
      {
        icon: FolderArchive,
        text: "Summary report ready to share with your CPA",
      },
    ],
    nextSteps: [
      "Share your rough customer count and states below.",
      "We confirm your scope within 1 business day and email a private upload link.",
      "You get your gap report and ordered cleanup list.",
    ],
    paidSteps: [
      "We email your private upload link within 1 business day.",
      "You drop in your exempt customer spreadsheet and any existing certificate PDFs.",
      "We review every file and send back your gap report and ordered cleanup list.",
    ],
    turnaround: "We reply within 1 business day.",
    ctaLabel: "Request Audit-Risk Scan",
    payCtaLabel: "Pay $299 and start your scan",
  },
  managed: {
    key: "managed",
    topic: "Managed Service: Managed Certificate Service ($399/mo)",
    name: "Managed Certificate Service",
    price: "$399",
    cadence: "per month",
    summary:
      "We handle buyer outreach, follow-ups, form checks, and renewal tracking for you, keeping your state folders organized and ready for review.",
    deliverables: [
      {
        icon: Mail,
        text: "Direct upload links sent to your buyers with polite follow-ups",
      },
      {
        icon: FileSearch,
        text: "Human review of flagged, handwritten, or incomplete forms",
      },
      {
        icon: CalendarClock,
        text: "Renewal reminders at 60, 30, and 7 days across all 50 US states",
      },
      {
        icon: FolderArchive,
        text: "State-sorted folders and downloadable review ZIPs",
      },
      {
        icon: Users,
        text: "Read-only access for your finance team and CPA",
      },
    ],
    nextSteps: [
      "Share your rough volume and states below.",
      "We reply within 1 business day with a confirmed scope and private upload link.",
      "We chase missing forms, verify every upload, and keep your folders current.",
    ],
    paidSteps: [
      "We email your private upload link within 1 business day.",
      "We set up your workspace, import your list, and confirm how buyer requests should be addressed.",
      "We run buyer follow-ups, review returned forms by hand, and invite your team and CPA with read-only access.",
    ],
    turnaround: "We reply within 1 business day.",
    ctaLabel: "Request Managed Service",
    payCtaLabel: "Start managed service — $399/mo",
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
    a: "No. Keep tax documents off public forms. Once we confirm your scope, we send you a private, encrypted upload link.",
  },
  {
    q: "Do I have to pay today to request a quote?",
    a: "No. Sending this form is free and does not require a card. For companies under 250 exempt customers, you can either wait for our reply or pay right after submitting to start sooner.",
  },
  {
    q: "What if we have more than 250 exempt customers?",
    a: "Pick the largest range on the form and add a rough number in the notes box. We review your volume first and send a flat quote before any billing starts.",
  },
  {
    q: "Can we manage certificates ourselves instead?",
    a: "Yes. If your team prefers to run collection in-house, start a 14-day free self-serve trial from our pricing page.",
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ManagedIntakeClient() {
  const searchParams = useSearchParams();
  const initialParam = (searchParams.get("service") || "").toLowerCase();
  const initialPaid = searchParams.get("paid") === "1";
  const initialRef = (searchParams.get("ref") || "").trim().toUpperCase();

  const [selected, setSelected] = useState<ServiceKey>(
    initialParam === "managed" ? "managed" : "scan"
  );
  const [paidConfirmed, setPaidConfirmed] = useState<boolean>(initialPaid);
  const [confirmedRef, setConfirmedRef] = useState<string>(initialRef);

  useEffect(() => {
    const param = (searchParams.get("service") || "").toLowerCase();
    if (param === "managed" || param === "scan") {
      setSelected(param);
    }
    if (searchParams.get("paid") === "1") {
      setPaidConfirmed(true);
      const refParam = (searchParams.get("ref") || "").trim().toUpperCase();
      if (refParam) setConfirmedRef(refParam);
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
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [eligibleForInstantPay, setEligibleForInstantPay] = useState<boolean>(true);

  const service = SERVICES[selected];
  const isCustomQuoteRange = customerCount.toLowerCase().includes("more than 250");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setCheckoutError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCompany = company.trim();

    if (!trimmedName || !trimmedEmail || !trimmedCompany) {
      setError("Enter your name, work email, and company name to continue.");
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("That email address does not look right. Check it and try again.");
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
          managedService: selected,
          customerCount,
          stateCount,
          notes: notes.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        ticketId?: string;
        eligibleForInstantPay?: boolean;
        error?: string;
      };
      if (res.ok && data.ok) {
        const refId = data.ticketId || "RECEIVED";
        const canPayNow =
          typeof data.eligibleForInstantPay === "boolean"
            ? data.eligibleForInstantPay
            : !isCustomQuoteRange;
        setSubmittedTicket(refId);
        setEligibleForInstantPay(canPayNow);
        if (canPayNow) {
          preloadDodoOverlaySdk();
        }
        return;
      }
      setError(
        data.error ||
          "We could not send your request right now. Try again or email support@saastaxcalc.com."
      );
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartCheckout = async () => {
    if (startingCheckout || !submittedTicket) return;
    setCheckoutError(null);
    setStartingCheckout(true);

    try {
      const res = await fetch("/api/managed-intake/checkout/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: selected,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          company: company.trim(),
          ticketId: submittedTicket,
          customerCount,
          stateCount,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        checkout_url?: string;
        ticketId?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.checkout_url) {
        setCheckoutError(
          data.error ||
            "Could not open checkout right now. Reply to your confirmation email and we will send your payment link directly."
        );
        setStartingCheckout(false);
        return;
      }

      const finalRef = data.ticketId || submittedTicket;
      await openDodoOverlayCheckout(data.checkout_url, {
        onOpened: () => {
          setStartingCheckout(false);
        },
        onStatus: (status) => {
          if (status === "succeeded") {
            setConfirmedRef(finalRef);
            setPaidConfirmed(true);
          } else if (status === "failed") {
            setCheckoutError("Your card was declined. Check your card details or try another card.");
          }
        },
        onClosed: (info) => {
          setStartingCheckout(false);
          if (info.lastStatus === "succeeded") {
            setConfirmedRef(finalRef);
            setPaidConfirmed(true);
          }
        },
        onExpired: () => {
          setStartingCheckout(false);
          setCheckoutError("That checkout session timed out. Click the button again to start a fresh one.");
        },
        onError: (msg) => {
          setStartingCheckout(false);
          setCheckoutError(msg);
        },
      });
    } catch {
      setStartingCheckout(false);
      setCheckoutError("Could not reach the server. Check your connection and try again.");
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
            Choose a one-time review or monthly management. Share your customer count and
            states below, and we will reply within one business day with a confirmed scope
            and a private upload link.
          </p>
        </header>

        <div className="mi-grid">
          {/* Left column: Paid confirmation, Submitted state, or Intake form */}
          <div className="mi-card">
            {paidConfirmed ? (
              <div className="mi-paid-view">
                <div className="mi-success-icon is-gold" aria-hidden="true">
                  <CheckCircle2 size={24} strokeWidth={2.2} />
                </div>
                <h2 className="mi-card-title">Payment received — we&apos;re on it</h2>
                {confirmedRef ? (
                  <div className="mi-ticket-pill is-paid">Request {confirmedRef} · Paid</div>
                ) : null}
                <p className="mi-card-sub">
                  Your <strong>{service.name}</strong> ({service.price} {service.cadence}) is
                  queued. We are sending a confirmation email with your receipt and next
                  steps{email ? ` to ${email}` : ""}.
                </p>

                <div className="mi-paid-steps-box">
                  <h3>What happens next</h3>
                  <ol className="mi-step-list">
                    {service.paidSteps.map((step, i) => (
                      <li key={step}>
                        <span className="mi-step-num" aria-hidden="true">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <p className="mi-paid-help">
                  Need to add a note before we send your upload link? Email{" "}
                  <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>
                  {confirmedRef ? ` with ${confirmedRef} in the subject` : ""}.
                </p>

                <div style={{ marginTop: 18 }}>
                  <Link href="/" className="mi-btn-outline">
                    Return to homepage
                  </Link>
                </div>
              </div>
            ) : submittedTicket ? (
              <div>
                <div className="mi-success-icon" aria-hidden="true">
                  <CheckCircle2 size={24} strokeWidth={2.2} />
                </div>
                <h2 className="mi-card-title">We received your request</h2>
                <div className="mi-ticket-pill">Request {submittedTicket}</div>
                <p className="mi-card-sub">
                  A confirmation email is on its way to <strong>{email}</strong>. We will
                  review your details for the {service.name} and reply within one business
                  day with your private upload link.
                </p>

                {eligibleForInstantPay ? (
                  <div className="mi-pay-box">
                    <h3>Want to skip the wait?</h3>
                    <p>
                      Your volume fits our standard flat rate. Pay now to move straight to
                      onboarding, or wait for our email reply first—nothing is charged
                      unless you start.
                    </p>
                    {checkoutError ? (
                      <div className="mi-error" role="alert" style={{ marginTop: 0, marginBottom: 12 }}>
                        <AlertCircle size={17} strokeWidth={2.1} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>{checkoutError}</span>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="mi-btn-gold"
                      onClick={handleStartCheckout}
                      disabled={startingCheckout}
                    >
                      {startingCheckout ? (
                        <>
                          <Loader2 size={16} className="mi-spin" />
                          <span>Opening secure checkout...</span>
                        </>
                      ) : (
                        <>
                          <span>{service.payCtaLabel}</span>
                          <ArrowRight size={15} strokeWidth={2.2} />
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="mi-quote-box">
                    <h3>Custom flat quote coming next</h3>
                    <p>
                      Because you have more than 250 exempt customers, we review your volume
                      and confirm a flat rate before any billing starts. Watch your inbox
                      within one business day.
                    </p>
                  </div>
                )}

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
                          setCheckoutError(null);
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
                    No card required. Skip attaching PDFs here; we send a private upload
                    link once we confirm your scope.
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

            <p className="mi-section-label">What&apos;s included</p>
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
                Keep tax IDs and buyer PDFs off this public form. You receive a private
                encrypted upload link after kickoff.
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
