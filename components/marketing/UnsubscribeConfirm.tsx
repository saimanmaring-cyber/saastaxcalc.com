"use client";

import React, { useState } from "react";

type Status = "idle" | "loading" | "done" | "error";

export default function UnsubscribeConfirm({ email, token }: { email: string; token: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function handleUnsubscribe() {
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch("/api/subscribe/unsubscribe/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ e: email, t: token }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Something went wrong. Please try again.");
      }
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (status === "done") {
    return (
      <p role="status" style={{ fontWeight: 600, color: "#0f7a4d", margin: 0 }}>
        Done. {email} will not receive further 2027 deadline updates from us.
      </p>
    );
  }

  return (
    <>
      <p style={{ marginTop: 0 }}>
        Stop sending 2027 deadline updates to <strong>{email}</strong>?
      </p>
      <div className="btn-row" style={{ justifyContent: "flex-start" }}>
        <button
          type="button"
          className="btn-primary"
          onClick={handleUnsubscribe}
          disabled={status === "loading"}
          aria-busy={status === "loading"}
          style={status === "loading" ? { cursor: "wait", opacity: 0.75 } : undefined}
        >
          {status === "loading" ? "Unsubscribing…" : "Unsubscribe"}
        </button>
      </div>
      {status === "error" && message ? (
        <p role="alert" style={{ fontSize: "13px", color: "#a4202a", margin: "10px 0 0" }}>
          {message}
        </p>
      ) : null}
    </>
  );
}
