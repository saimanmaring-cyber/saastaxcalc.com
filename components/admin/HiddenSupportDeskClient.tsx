"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Fingerprint,
  Headphones,
  Mail,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import "@/components/ecm/EcmSupportCenterStyles.css";

interface RegisteredDevice {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

function base64UrlToUint8Array(b64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64url.length % 4)) % 4);
  const b64 = (b64url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(b64);
  const arr = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function guessDeviceLabel(): string {
  if (typeof navigator === "undefined") return "My Device";
  const ua = navigator.userAgent || "";
  if (/iPhone/i.test(ua)) return "iPhone (Face ID)";
  if (/iPad/i.test(ua)) return "iPad (Face ID / Touch ID)";
  if (/Android/i.test(ua)) return "Android Phone";
  if (/Macintosh|Mac OS X/i.test(ua)) return "MacBook (Touch ID)";
  if (/Windows/i.test(ua)) return "Windows PC";
  return "My Device";
}

export function HiddenSupportDeskClient({ gate }: { gate: string }) {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [founderEmail, setFounderEmail] = useState<string | null>(null);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [passkeys, setPasskeys] = useState<RegisteredDevice[]>([]);

  const [busyPasskey, setBusyPasskey] = useState(false);
  const [busyMagic, setBusyMagic] = useState(false);
  const [magicSentMsg, setMagicSentMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Device management drawer (inside signed-in desk)
  const [showDevices, setShowDevices] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState(() => guessDeviceLabel());
  const [registeringDevice, setRegisteringDevice] = useState(false);
  const [deviceNotice, setDeviceNotice] = useState<string | null>(null);

  const supportsWebAuthn =
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    Boolean(navigator.credentials);

  const checkSession = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(`/api/support-desk/auth/?gate=${encodeURIComponent(gate)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setAuthenticated(Boolean(data.authenticated));
        setFounderEmail(typeof data.email === "string" ? data.email : null);
        setHasPasskey(Boolean(data.hasPasskey));
        setPasskeys(Array.isArray(data.passkeys) ? data.passkeys : []);
      } else {
        setAuthenticated(false);
      }
    } catch {
      setAuthenticated(false);
    } finally {
      setChecking(false);
    }
  }, [gate]);

  useEffect(() => {
    void checkSession();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("link") === "expired") {
        setError("That sign-in link has expired or was already used. Request a fresh 5-minute link below.");
      }
    }
  }, [checkSession]);

  const handlePasskeySignIn = async () => {
    if (!supportsWebAuthn || busyPasskey) return;
    setBusyPasskey(true);
    setError(null);
    setMagicSentMsg(null);
    try {
      const optRes = await fetch("/api/support-desk/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "passkey_login_options", gate }),
      });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData?.ok) {
        setError(optData?.error || "Could not start Face ID / Touch ID sign-in.");
        return;
      }

      const allowCredentials = Array.isArray(optData.allowCredentials)
        ? optData.allowCredentials.map((c: { id: string }) => ({
            id: base64UrlToUint8Array(c.id),
            type: "public-key" as const,
          }))
        : [];

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: base64UrlToUint8Array(optData.challenge),
          rpId: optData.rpId,
          allowCredentials,
          userVerification: "required",
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!assertion) {
        setError("Sign-in was cancelled.");
        return;
      }

      const response = assertion.response as AuthenticatorAssertionResponse;
      const verRes = await fetch("/api/support-desk/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "passkey_login_verify",
          gate,
          challengeId: optData.challengeId,
          credentialId: bufferToBase64Url(assertion.rawId),
          authenticatorData: bufferToBase64Url(response.authenticatorData),
          clientDataJSON: bufferToBase64Url(response.clientDataJSON),
          signature: bufferToBase64Url(response.signature),
        }),
      });
      const verData = await verRes.json().catch(() => ({}));
      if (!verRes.ok || !verData?.ok) {
        setError(verData?.error || "Could not verify Face ID / Touch ID.");
        return;
      }
      await checkSession();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("abort") || msg.toLowerCase().includes("notallowed")) {
        setError("Face ID / Touch ID prompt was cancelled.");
      } else {
        setError("Could not complete Face ID / Touch ID sign-in on this device.");
      }
    } finally {
      setBusyPasskey(false);
    }
  };

  const handleRequestMagicLink = async () => {
    if (busyMagic) return;
    setBusyMagic(true);
    setError(null);
    setMagicSentMsg(null);
    try {
      const res = await fetch("/api/support-desk/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "request_magic_link", gate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not send the sign-in link right now.");
        return;
      }
      setMagicSentMsg(
        data.message || "A 5-minute sign-in link has been sent to your private founder inbox."
      );
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyMagic(false);
    }
  };

  const handleRegisterThisDevice = async () => {
    if (!supportsWebAuthn || registeringDevice) return;
    setRegisteringDevice(true);
    setDeviceNotice(null);
    try {
      const optRes = await fetch("/api/support-desk/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "passkey_register_options" }),
      });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData?.ok) {
        setDeviceNotice(optData?.error || "Could not start device setup.");
        return;
      }

      const excludeCredentials = Array.isArray(optData.excludeCredentials)
        ? optData.excludeCredentials.map((c: { id: string }) => ({
            id: base64UrlToUint8Array(c.id),
            type: "public-key" as const,
          }))
        : [];

      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: base64UrlToUint8Array(optData.challenge),
          rp: { id: optData.rpId, name: optData.rpName },
          user: {
            id: base64UrlToUint8Array(optData.user.id),
            name: optData.user.name,
            displayName: optData.user.displayName,
          },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
            residentKey: "preferred",
          },
          excludeCredentials,
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!cred) {
        setDeviceNotice("Device setup was cancelled.");
        return;
      }

      const response = cred.response as AuthenticatorAttestationResponse & {
        getPublicKey?: () => ArrayBuffer | null;
        getPublicKeyAlgorithm?: () => number;
      };
      const spki = typeof response.getPublicKey === "function" ? response.getPublicKey() : null;
      if (!spki) {
        setDeviceNotice(
          "This browser does not support saving Face ID / Touch ID keys. Try Safari or Chrome."
        );
        return;
      }

      const verRes = await fetch("/api/support-desk/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "passkey_register_verify",
          challengeId: optData.challengeId,
          credentialId: bufferToBase64Url(cred.rawId),
          clientDataJSON: bufferToBase64Url(response.clientDataJSON),
          publicKeySpki: bufferToBase64Url(spki),
          algorithm:
            typeof response.getPublicKeyAlgorithm === "function"
              ? response.getPublicKeyAlgorithm()
              : -7,
          label: deviceLabel.trim() || guessDeviceLabel(),
        }),
      });
      const verData = await verRes.json().catch(() => ({}));
      if (!verRes.ok || !verData?.ok) {
        setDeviceNotice(verData?.error || "Could not save this device.");
        return;
      }
      if (Array.isArray(verData.passkeys)) {
        setPasskeys(verData.passkeys);
        setHasPasskey(verData.passkeys.length > 0);
      }
      setDeviceNotice("Device added! Next time you can unlock with Face ID / Touch ID in one tap.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("invalidstate")) {
        setDeviceNotice("This device is already registered for Face ID / Touch ID.");
      } else {
        setDeviceNotice("Face ID / Touch ID setup was cancelled or unavailable on this browser.");
      }
    } finally {
      setRegisteringDevice(false);
    }
  };

  const handleRemoveDevice = async (id: string) => {
    const res = await fetch("/api/support-desk/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "passkey_remove", id }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok && Array.isArray(data.passkeys)) {
      setPasskeys(data.passkeys);
      setHasPasskey(data.passkeys.length > 0);
      setDeviceNotice("Device removed.");
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/support-desk/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => {});
    setAuthenticated(false);
    setFounderEmail(null);
    setShowDevices(false);
  };

  if (checking) {
    return (
      <div className="stc-desk-page">
        <div className="stc-desk-login-wrap">
          <div className="stc-desk-login-card" style={{ textAlign: "center", alignItems: "center" }}>
            <Headphones size={26} color="#17231d" />
            <div style={{ fontSize: 14, color: "#5b685c", fontWeight: 600 }}>
              Checking device session…
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="stc-desk-page">
        <div className="stc-desk-login-wrap">
          <div className="stc-desk-login-card">
            <span className="stc-desk-login-badge">
              <ShieldCheck size={14} /> SaaSTaxCalc Founder Desk
            </span>

            <div>
              <h1 className="stc-desk-login-title">Unlock with your device</h1>
              <p className="stc-desk-login-sub">
                Passwordless sign-in for your private Founder Desk and Support Inbox. Use Face ID or Touch ID on a saved device, or send a one-time 5-minute link to your private inbox.
              </p>
            </div>

            {error && (
              <div className="stc-sup-error" role="alert">
                <span>{error}</span>
              </div>
            )}

            {magicSentMsg && (
              <div
                style={{
                  padding: "11px 13px",
                  borderRadius: 10,
                  background: "#edf2e6",
                  border: "1px solid #c5cfb8",
                  color: "#17231d",
                  fontSize: 13,
                  lineHeight: 1.45,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                }}
              >
                <CheckCircle2 size={16} color="#1e8e4e" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{magicSentMsg}</span>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {hasPasskey && supportsWebAuthn && (
                <button
                  type="button"
                  className="stc-sup-btn-primary"
                  style={{ width: "100%", padding: "12px 16px" }}
                  disabled={busyPasskey}
                  onClick={() => void handlePasskeySignIn()}
                >
                  <Fingerprint size={17} />
                  {busyPasskey ? "Waiting for device…" : "Sign in with Face ID / Touch ID"}
                </button>
              )}

              <button
                type="button"
                className={hasPasskey ? "stc-sup-btn-secondary" : "stc-sup-btn-primary"}
                style={{ width: "100%", padding: "12px 16px" }}
                disabled={busyMagic}
                onClick={() => void handleRequestMagicLink()}
              >
                <Mail size={15} />
                {busyMagic ? "Sending link…" : "Email me a 5-minute sign-in link"}
              </button>
            </div>

            <p style={{ margin: 0, fontSize: 12, color: "#5b685c", lineHeight: 1.5 }}>
              Tip: Once signed in on your phone, tap <strong>Face ID</strong> in the top bar to save Face ID, then use your browser&apos;s <strong>Add to Home Screen</strong> for one-tap access.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const initialTab =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("tab") === "support"
      ? "support"
      : "overview";

  return (
    <div style={{ minHeight: "100vh", background: "#f3f5ec" }}>
      {showDevices && (
        <div
          style={{
            maxWidth: 680,
            margin: "0 auto 14px",
            background: "#fafbf7",
            border: "1px solid #d5dbc9",
            borderRadius: 14,
            padding: "16px 18px",
            boxShadow: "0 8px 22px rgba(17, 26, 22, 0.06)",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Smartphone size={17} color="#17231d" />
              <strong style={{ fontSize: 14.5, color: "#111a16" }}>
                Trusted Devices (Face ID / Touch ID)
              </strong>
            </div>
            <button
              type="button"
              className="stc-sup-icon-btn"
              aria-label="Close trusted devices"
              onClick={() => setShowDevices(false)}
            >
              <X size={16} />
            </button>
          </div>

          <p style={{ margin: 0, fontSize: 12.5, color: "#5b685c", lineHeight: 1.5 }}>
            Add your phone and MacBook so you can unlock this Support Desk with Face ID or Touch ID without waiting for an email link.
          </p>

          {deviceNotice && (
            <div
              style={{
                padding: "9px 12px",
                borderRadius: 9,
                background: "#edf2e6",
                border: "1px solid #c5cfb8",
                color: "#17231d",
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {deviceNotice}
            </div>
          )}

          {passkeys.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {passkeys.map((pk) => (
                <div key={pk.id} className="stc-desk-qr-item">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#111a16" }}>
                      {pk.label}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                      Added {new Date(pk.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      {pk.lastUsedAt
                        ? ` · Last used ${new Date(pk.lastUsedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                        : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="stc-sup-icon-btn"
                    title="Remove device"
                    onClick={() => void handleRemoveDevice(pk.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {supportsWebAuthn && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                type="text"
                className="stc-sup-input"
                style={{ flex: "1 1 200px", padding: "8px 11px", fontSize: 13, background: "#f3f5ec" }}
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Device name (e.g., iPhone Face ID)"
              />
              <button
                type="button"
                className="stc-sup-btn-primary"
                disabled={registeringDevice}
                onClick={() => void handleRegisterThisDevice()}
              >
                <Plus size={14} />
                {registeringDevice ? "Waiting for Face ID / Touch ID…" : "Add this device"}
              </button>
            </div>
          )}
        </div>
      )}

      <AdminDashboardClient
        embeddedMode={{
          founderEmail,
          onSignOut: () => void handleSignOut(),
          initialSection: initialTab,
          extraHeaderButton: (
            <button
              type="button"
              className={`stc-desk-tool-btn ${showDevices ? "active" : ""}`}
              onClick={() => setShowDevices((prev) => !prev)}
              title="Manage Face ID / Touch ID devices"
            >
              <Fingerprint size={13} />
              <span>Face ID ({passkeys.length})</span>
            </button>
          ),
        }}
      />
    </div>
  );
}
