"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f8fafc",
        color: "#0f172a",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <section
        aria-label="Unexpected page error"
        style={{
          width: "100%",
          maxWidth: "520px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "16px",
          boxShadow: "0 10px 30px rgba(11, 34, 77, 0.08)",
          padding: "32px 28px",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "13px",
            fontWeight: 700,
            color: "#1d4ed8",
            background: "#eff6ff",
            border: "1px solid #dbeafe",
            borderRadius: "999px",
            padding: "4px 12px",
            marginBottom: "16px",
          }}
        >
          SaaSTaxCalc
        </div>

        <h1
          style={{
            margin: "0 0 10px",
            fontSize: "24px",
            lineHeight: 1.25,
            fontWeight: 800,
            color: "#0b224d",
          }}
        >
          Something went wrong on this page
        </h1>

        <p
          style={{
            margin: "0 0 22px",
            fontSize: "15px",
            lineHeight: 1.6,
            color: "#475569",
          }}
        >
          We hit an unexpected display hiccup while loading this screen. Your
          account, customers, and exemption certificates are safe. Try reloading
          this view below.
        </p>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "20px",
          }}
        >
          <button
            type="button"
            onClick={() => reset()}
            style={{
              padding: "10px 18px",
              borderRadius: "10px",
              border: "none",
              background: "#0b224d",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Try Again
          </button>

          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 16px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#0b224d",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Refresh Page
          </button>

          <Link
            href="/"
            style={{
              padding: "10px 16px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              color: "#0b224d",
              fontSize: "14px",
              fontWeight: 600,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            Go Home
          </Link>
        </div>

        <p
          style={{
            margin: 0,
            paddingTop: "16px",
            borderTop: "1px solid #f1f5f9",
            fontSize: "13px",
            color: "#64748b",
            lineHeight: 1.5,
          }}
        >
          If this keeps happening, email{" "}
          <a
            href="mailto:support@saastaxcalc.com"
            style={{ color: "#1d4ed8", fontWeight: 600, textDecoration: "none" }}
          >
            support@saastaxcalc.com
          </a>{" "}
          and we&apos;ll help right away.
          {error?.digest ? (
            <span style={{ display: "block", marginTop: "6px", fontSize: "12px", color: "#94a3b8" }}>
              Error reference: {error.digest}
            </span>
          ) : null}
        </p>
      </section>
    </main>
  );
}
