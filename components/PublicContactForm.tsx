"use client";

import { useState } from "react";

const TOPICS = [
  "General Question",
  "Pricing & Enterprise Plans",
  "Exemption Certificate Manager Support",
  "Tax Rate Correction",
  "Partnership / Press",
  "Other",
];

export default function PublicContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [topic, setTopic] = useState("General Question");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readyMailto, setReadyMailto] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const buildEmailSummary = () => {
    const subject = `[SaaSTaxCalc] ${topic} — ${name.trim()}`;
    const bodyLines = [
      `Name: ${name.trim()}`,
      `Work Email: ${email.trim()}`,
      company.trim() ? `Company: ${company.trim()}` : null,
      `Topic: ${topic}`,
      "",
      message.trim(),
    ]
      .filter((line): line is string => line !== null)
      .join("\n");
    return { subject, bodyLines };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSentSuccess(false);
    setReadyMailto(null);
    setCopied(false);
    setCopyError(false);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedEmail || trimmedMessage.length < 10) {
      setError("Please fill in your name, email address, and a message of at least 10 characters.");
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid work email address (for example, jane@company.com).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          company: company.trim(),
          topic,
          message: trimmedMessage,
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setSentSuccess(true);
        setName("");
        setEmail("");
        setCompany("");
        setMessage("");
        return;
      }
      const { subject, bodyLines } = buildEmailSummary();
      setReadyMailto(`mailto:support@saastaxcalc.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines)}`);
      setError(data.error || "Could not send your message directly right now. You can copy or send it via your email app below.");
    } catch {
      const { subject, bodyLines } = buildEmailSummary();
      setReadyMailto(`mailto:support@saastaxcalc.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines)}`);
      setError("Network error while sending your message. You can copy or send it via your email app below.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    const { subject, bodyLines } = buildEmailSummary();
    const fullText = `To: support@saastaxcalc.com\nSubject: ${subject}\n\n${bodyLines}`;
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = fullText;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) {
          setCopied(true);
          return;
        }
      } catch {
        // Fall through to copyError state
      }
      setCopied(false);
      setCopyError(true);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        aria-hidden="true"
        style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", opacity: 0 }}
      />
      {sentSuccess && (
        <div
          role="status"
          style={{
            padding: "14px 16px",
            borderRadius: "10px",
            background: "#f0fdf4",
            border: "1px solid #bbf7d0",
            color: "#166534",
            fontSize: "13.5px",
            lineHeight: 1.55,
          }}
        >
          <strong>Message sent!</strong> Thank you for reaching out — our team received your note and will reply to your email shortly.
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            fontSize: "13.5px",
            lineHeight: 1.5,
          }}
        >
          {error}
        </div>
      )}

      {readyMailto && (
        <div
          style={{
            padding: "14px 16px",
            borderRadius: "10px",
            background: "#f0fdf4",
            border: "1px solid #bbf7d0",
            color: "#166534",
            fontSize: "13.5px",
            lineHeight: 1.55,
          }}
        >
          <p style={{ margin: "0 0 10px" }}>
            Your email app should now be open with your message pre-filled to{" "}
            <strong>support@saastaxcalc.com</strong>. Using webmail (Gmail/Outlook) or nothing
            opened? Copy your formatted message below and send it directly to{" "}
            <strong>support@saastaxcalc.com</strong>:
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            <a
              href={readyMailto}
              className="btn-primary"
              style={{ textDecoration: "none", fontSize: "13px", padding: "7px 12px" }}
            >
              Open Email App
            </a>
            <button
              type="button"
              onClick={handleCopyMessage}
              className="btn-secondary"
              style={{ cursor: "pointer", fontSize: "13px", padding: "7px 12px" }}
            >
              {copied ? "Copied to Clipboard!" : "Copy Message & Email"}
            </button>
          </div>
          {copied && (
            <p style={{ margin: "8px 0 0", fontSize: "12.5px", color: "#15803d", fontWeight: 600 }}>
              Copied! Paste into your webmail client and send to support@saastaxcalc.com.
            </p>
          )}
          {copyError && (
            <p style={{ margin: "8px 0 0", fontSize: "12.5px", color: "#b91c1c" }}>
              Clipboard access was blocked. Please email <strong>support@saastaxcalc.com</strong> directly.
            </p>
          )}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
        <div>
          <label
            htmlFor="public-contact-name"
            style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#1c2b21", marginBottom: "5px" }}
          >
            Your Name <span style={{ color: "#dc2626" }}>*</span>
          </label>
          <input
            id="public-contact-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Smith"
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cdd6c6",
              fontSize: "14px",
              color: "#1c2b21",
              background: "#ffffff",
            }}
          />
        </div>

        <div>
          <label
            htmlFor="public-contact-email"
            style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#1c2b21", marginBottom: "5px" }}
          >
            Work Email <span style={{ color: "#dc2626" }}>*</span>
          </label>
          <input
            id="public-contact-email"
            type="email"
            required
            maxLength={160}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@company.com"
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cdd6c6",
              fontSize: "14px",
              color: "#1c2b21",
              background: "#ffffff",
            }}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
        <div>
          <label
            htmlFor="public-contact-topic"
            style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#1c2b21", marginBottom: "5px" }}
          >
            Topic <span style={{ color: "#dc2626" }}>*</span>
          </label>
          <select
            id="public-contact-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cdd6c6",
              fontSize: "14px",
              color: "#1c2b21",
              background: "#ffffff",
            }}
          >
            {TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="public-contact-company"
            style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#1c2b21", marginBottom: "5px" }}
          >
            Company <span style={{ color: "#68705f", fontWeight: 400 }}>(Optional)</span>
          </label>
          <input
            id="public-contact-company"
            type="text"
            maxLength={120}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Acme Software Inc."
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #cdd6c6",
              fontSize: "14px",
              color: "#1c2b21",
              background: "#ffffff",
            }}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="public-contact-message"
          style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#1c2b21", marginBottom: "5px" }}
        >
          Message <span style={{ color: "#dc2626" }}>*</span>
        </label>
        <textarea
          id="public-contact-message"
          rows={5}
          required
          minLength={10}
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us how we can help, or share the city, state, and effective date for a tax rate update..."
          style={{
            width: "100%",
            padding: "10px 12px",
            borderRadius: "8px",
            border: "1px solid #cdd6c6",
            fontSize: "14px",
            color: "#1c2b21",
            background: "#ffffff",
            resize: "vertical",
          }}
        />
      </div>

      <button
        type="submit"
        className="btn-primary"
        disabled={submitting}
        style={{
          width: "100%",
          padding: "11px 18px",
          fontSize: "14.5px",
          fontWeight: 700,
          cursor: submitting ? "not-allowed" : "pointer",
          opacity: submitting ? 0.7 : 1,
        }}
      >
        {submitting ? "Sending message…" : "Send Message →"}
      </button>
    </form>
  );
}
