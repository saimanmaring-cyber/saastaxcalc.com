import React from "react";

export default function DashboardLoading() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f4f7fb",
        padding: "24px",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #d7e0ec",
          borderRadius: "10px",
          padding: "22px 28px",
          color: "#0b2251",
          fontSize: "14px",
          fontWeight: 600,
          boxShadow: "0 2px 10px rgba(11, 34, 81, 0.05)",
        }}
      >
        Loading your compliance workspace…
      </div>
    </div>
  );
}
