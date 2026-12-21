"use client";

import dynamic from "next/dynamic";

const EcmDashboardPage = dynamic(
  () => import("@/app/exemptions/dashboard/page"),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f3f5ec",
          color: "#17221a",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <div
          style={{
            padding: "22px 28px",
            borderRadius: "16px",
            background: "#ffffff",
            border: "1px solid #e0e6dc",
            boxShadow: "0 10px 26px rgba(30, 42, 32, 0.06)",
            textAlign: "center",
            maxWidth: "360px",
            width: "100%",
          }}
        >
          <div
            style={{
              fontSize: "15px",
              fontWeight: 700,
              marginBottom: "6px",
              color: "#17221a",
            }}
          >
            Opening live sandbox…
          </div>
          <div style={{ fontSize: "13px", color: "#59665d" }}>
            Preparing your interactive walkthrough and audio guide.
          </div>
        </div>
      </div>
    ),
  }
);

/**
 * Client-only mount for the live ECM sandbox on /try/ so SSR and initial
 * client hydration match without window-dependent state mismatches, while
 * serving a full crawlable navigation + overview + FAQ shell in raw HTML.
 */
export function EcmTryDashboardClient() {
  return <EcmDashboardPage />;
}
