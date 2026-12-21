"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[ECM Dashboard Error]", error);
  }, [error]);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 16px",
        background: "#f4f7fb",
      }}
    >
      <div
        style={{
          maxWidth: "460px",
          width: "100%",
          background: "#ffffff",
          border: "1px solid #d7e0ec",
          borderRadius: "10px",
          padding: "28px 24px",
          textAlign: "center",
          boxShadow: "0 4px 18px rgba(11, 34, 81, 0.07)",
        }}
      >
        <h2 style={{ margin: "0 0 8px", fontSize: "19px", color: "#0b2251" }}>
          Dashboard encountered a hiccup
        </h2>
        <p style={{ margin: "0 0 20px", fontSize: "13.5px", color: "#475569", lineHeight: 1.55 }}>
          Your customers, certificates, and audit history are safely saved. Click below to reload your workspace.
        </p>
        <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              background: "#0b2251",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              padding: "9px 16px",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Reload Workspace
          </button>
          <Link
            href="/exemptions/login/"
            style={{
              background: "#f1f5f9",
              color: "#0b2251",
              border: "1px solid #cbd5e1",
              borderRadius: "6px",
              padding: "9px 16px",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
