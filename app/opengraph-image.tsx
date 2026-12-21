import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt =
  "50-State Exemption Certificate Management for B2B SaaS — Zero-Login eSign · Starts at $29/mo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const highlights = [
    { label: "Starting Price", value: "$29/mo (14-Day Free Trial)" },
    { label: "State Coverage", value: "All 50 US States + SST & MTC" },
    { label: "Buyer Experience", value: "Zero-Login Magic Link & eSign" },
    { label: "Billing Stack", value: "Pairs with Stripe Tax & Chargebee" },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#f3f5ec",
          fontFamily: "sans-serif",
          color: "#111a16",
        }}
      >
        {/* Top Forest Header Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#17231d",
            padding: "22px 48px",
            borderBottom: "3px solid #0d1612",
          }}
        >
          <span
            style={{
              color: "#ffffff",
              fontSize: "34px",
              fontWeight: 800,
              letterSpacing: "-0.03em",
            }}
          >
            SaaSTaxCalc
          </span>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              backgroundColor: "#fafbf7",
              color: "#17231d",
              borderRadius: "999px",
              padding: "8px 20px",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            STARTS AT $29/MO · 14-DAY FREE TRIAL
          </div>
        </div>

        {/* Main Content Area */}
        <div
          style={{
            flex: 1,
            display: "flex",
            padding: "36px 48px",
            gap: "32px",
            alignItems: "stretch",
          }}
        >
          {/* Left Copy Column */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              width: "58%",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  fontSize: "16px",
                  fontWeight: 700,
                  letterSpacing: "0.14em",
                  color: "#465347",
                  textTransform: "uppercase",
                }}
              >
                EXEMPTION CERTIFICATE MANAGEMENT FOR B2B SAAS
              </div>
              <div
                style={{
                  fontSize: "46px",
                  fontWeight: 800,
                  color: "#0b141c",
                  lineHeight: 1.08,
                  letterSpacing: "-0.03em",
                }}
              >
                50-State Exemption Certificate Management for B2B SaaS
              </div>
              <div
                style={{
                  fontSize: "23px",
                  color: "#3a4a3f",
                  lineHeight: 1.4,
                }}
              >
                Zero-Login eSign · Starts at $29/mo
              </div>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: "18px",
                color: "#465347",
                fontWeight: 600,
              }}
            >
              CDTFA-230 · CO DR 5002 · SST F0003 · MTC · 1-Click Audit ZIPs
            </div>
          </div>

          {/* Right Brand Card */}
          <div
            style={{
              width: "42%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              backgroundColor: "#fafbf7",
              border: "2px solid #dfe4d6",
              borderRadius: "16px",
              padding: "26px 28px",
            }}
          >
            <div
              style={{
                fontSize: "20px",
                fontWeight: 800,
                color: "#17231d",
                paddingBottom: "14px",
                borderBottom: "1px solid #dfe4d6",
              }}
            >
              Built for Finance &amp; Stripe Tax Teams
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "14px" }}>
              {highlights.map((item) => (
                <div
                  key={item.label}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "3px",
                  }}
                >
                  <span style={{ fontSize: "14px", fontWeight: 700, color: "#5b685c" }}>
                    {item.label}
                  </span>
                  <span style={{ fontSize: "20px", fontWeight: 700, color: "#111a16" }}>
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
