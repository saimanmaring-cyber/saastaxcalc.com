"use client";

import { AUDITOR_PASSCODE_MAX_LENGTH, AUDITOR_PASSCODE_MIN_LENGTH, describeAuditorPasscodeProblem } from "@/lib/ecm/ecmPasswordPolicy";
import React, { useEffect, useState } from "react";
import { getActiveOrg } from "@/lib/ecm/ecmSession";
import { Check, Copy, Link2, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";

interface AuditorLinkItem {
  id: string;
  label: string;
  states: string[];
  expiresAt: string;
  createdAt: string;
  createdBy: string;
  hasPasscode: boolean;
  revoked: boolean;
  revokedAt: string | null;
  accessCount: number;
  lastAccessedAt: string | null;
  shareUrl: string;
}

export default function EcmAuditorLinksCard({
  availableStates,
  canManage,
  onToast,
  orgId,
}: {
  availableStates: string[];
  canManage: boolean;
  onToast: (msg: string) => void;
  orgId?: string;
}) {
  const resolvedOrgId = orgId || getActiveOrg()?.id || "";
  const [links, setLinks] = useState<AuditorLinkItem[]>([]);
  const [renderNowMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [label, setLabel] = useState("");
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [expiresInDays, setExpiresInDays] = useState(14);
  const [passcode, setPasscode] = useState("");
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchLinks = async () => {
    setFetchError(null);
    try {
      const query = resolvedOrgId ? `?org_id=${encodeURIComponent(resolvedOrgId)}` : "";
      const res = await fetch(`/api/ecm/auditor-links/${query}`, { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        links?: AuditorLinkItem[];
      };
      if (!res.ok || !data.ok) {
        setFetchError(data.error || "Could not load auditor share links.");
        return;
      }
      if (Array.isArray(data.links)) {
        setLinks(data.links);
      }
    } catch {
      setFetchError("Network error while loading auditor share links.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (canManage) {
        void fetchLinks();
      } else {
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [canManage, resolvedOrgId]);

  const toggleState = (code: string) => {
    setSelectedStates((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || creating) return;
    const passcodeProblem = passcode.trim() ? describeAuditorPasscodeProblem(passcode.trim()) : null;
    if (passcodeProblem) {
      onToast(passcodeProblem);
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/ecm/auditor-links/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(resolvedOrgId ? { org_id: resolvedOrgId } : {}),
          label: label.trim() || "State Sales Tax Audit Room",
          states: selectedStates,
          expiresInDays,
          ...(passcode.trim() ? { passcode: passcode.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        link?: AuditorLinkItem;
      };
      if (!res.ok || !data.ok || !data.link) {
        onToast(data.error || "Could not create auditor link.");
        return;
      }
      setLinks((prev) => [data.link!, ...prev]);
      setLabel("");
      setSelectedStates([]);
      setPasscode("");
      setExpiresInDays(14);
      setShowForm(false);
      onToast("Read-only auditor share link created.");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (item: AuditorLinkItem) => {
    try {
      await navigator.clipboard.writeText(item.shareUrl);
      setCopiedId(item.id);
      onToast("Auditor share link copied to clipboard.");
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      onToast("Could not copy link — please copy it manually.");
    }
  };

  const handleRevoke = async (item: AuditorLinkItem) => {
    if (revokingId) return;
    setRevokingId(item.id);
    try {
      const res = await fetch("/api/ecm/auditor-links/", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, ...(resolvedOrgId ? { org_id: resolvedOrgId } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || "Could not revoke link.");
        return;
      }
      setLinks((prev) =>
        prev.map((l) =>
          l.id === item.id ? { ...l, revoked: true, revokedAt: new Date().toISOString() } : l
        )
      );
      onToast(`Revoked "${item.label}".`);
    } finally {
      setRevokingId(null);
    }
  };

  if (!canManage) return null;

  return (
    <section
      style={{
        background: "#FFFFFF",
        border: "1px solid #CBD5E1",
        borderRadius: "10px",
        padding: "16px 18px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          marginBottom: showForm || links.length > 0 ? "14px" : 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "8px",
              background: "#EFF6FF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ShieldCheck size={18} color="#2c5e3f" />
          </div>
          <div>
            <div style={{ fontSize: "14.5px", fontWeight: 700, color: "#0B224D" }}>
              Read-Only Auditor Share Links
            </div>
            <div style={{ fontSize: "12.5px", color: "#475569" }}>
              Share approved certificates for selected states with a state auditor or CPA—no login required, expires automatically, revocable in 1 click.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            height: "34px",
            padding: "0 13px",
            background: showForm ? "#F1F5F9" : "#2c5e3f",
            color: showForm ? "#0F172A" : "#FFFFFF",
            border: showForm ? "1px solid #CBD5E1" : "none",
            borderRadius: "6px",
            fontWeight: 700,
            fontSize: "12.5px",
            cursor: "pointer",
          }}
        >
          <Plus size={14} /> {showForm ? "Cancel" : "Create Auditor Link"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          style={{
            background: "#F8FAFC",
            border: "1px solid #E2E8F0",
            borderRadius: "8px",
            padding: "14px",
            marginBottom: "14px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                Audit Room Label
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. 2027 CA CDTFA Audit"
                maxLength={100}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "6px",
                  fontSize: "13px",
                  background: "#FFFFFF",
                }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                Link Expiration
              </label>
              <select
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(Number(e.target.value))}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "6px",
                  fontSize: "13px",
                  background: "#FFFFFF",
                }}
              >
                <option value={7}>7 Days</option>
                <option value={14}>14 Days</option>
                <option value={30}>30 Days</option>
                <option value={60}>60 Days</option>
                <option value={90}>90 Days</option>
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                Optional Passcode (Recommended)
              </label>
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={`Min ${AUDITOR_PASSCODE_MIN_LENGTH} chars (leave blank for none)`}
                maxLength={AUDITOR_PASSCODE_MAX_LENGTH}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "6px",
                  fontSize: "13px",
                  background: "#FFFFFF",
                }}
              />
            </div>
          </div>

          {availableStates.length > 0 && (
            <div>
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                Restrict to Specific States (leave unchecked to include all states):
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {availableStates.map((st) => {
                  const active = selectedStates.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => toggleState(st)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                        border: active ? "1px solid #2c5e3f" : "1px solid #CBD5E1",
                        background: active ? "#EFF6FF" : "#FFFFFF",
                        color: active ? "#2c5e3f" : "#334155",
                      }}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="submit"
              disabled={creating}
              style={{
                padding: "8px 16px",
                background: "#0B2247",
                color: "#FFFFFF",
                border: "none",
                borderRadius: "6px",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {creating ? "Creating..." : "Generate Secure Read-Only Link"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div style={{ fontSize: "12.5px", color: "#64748B", padding: "6px 0" }}>
          Loading auditor share links...
        </div>
      ) : fetchError ? (
        <div style={{ fontSize: "12.5px", color: "#B91C1C", padding: "6px 0" }}>
          {fetchError}
        </div>
      ) : links.length === 0 ? (
        <div style={{ fontSize: "12.5px", color: "#64748B", padding: "4px 0" }}>
          No auditor share links created yet. Create one whenever a state auditor or client CPA requests your approved certificates.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {links.map((item) => {
            const isExpired = !item.revoked && renderNowMs > Date.parse(item.expiresAt);
            const isActive = !item.revoked && !isExpired;
            return (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "7px",
                  border: "1px solid #E2E8F0",
                  background: isActive ? "#F8FAFC" : "#FFFFFF",
                  opacity: isActive ? 1 : 0.72,
                }}
              >
                <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <Link2 size={14} color={isActive ? "#2c5e3f" : "#94A3B8"} />
                    <span style={{ fontWeight: 700, fontSize: "13px", color: "#0F172A" }}>
                      {item.label}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: item.revoked
                          ? "#FEE2E2"
                          : isExpired
                            ? "#FEF3C7"
                            : "#DCFCE7",
                        color: item.revoked
                          ? "#B91C1C"
                          : isExpired
                            ? "#B45309"
                            : "#15803D",
                      }}
                    >
                      {item.revoked ? "Revoked" : isExpired ? "Expired" : "Active"}
                    </span>
                    {item.hasPasscode && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "3px",
                          fontSize: "11px",
                          fontWeight: 600,
                          color: "#334155",
                        }}
                      >
                        <Lock size={11} /> Passcode
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569", marginTop: "3px" }}>
                    Scope: <strong>{item.states.length > 0 ? item.states.join(", ") : "All States"}</strong> &middot;{" "}
                    Expires {new Date(item.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} &middot;{" "}
                    {item.accessCount} {item.accessCount === 1 ? "view" : "views"}
                  </div>
                </div>

                {isActive && (
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        padding: "6px 10px",
                        background: "#FFFFFF",
                        color: "#0F172A",
                        border: "1px solid #CBD5E1",
                        borderRadius: "5px",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {copiedId === item.id ? <Check size={13} color="#15803D" /> : <Copy size={13} />}
                      {copiedId === item.id ? "Copied" : "Copy Link"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevoke(item)}
                      disabled={revokingId === item.id}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "6px 10px",
                        background: "#FEF2F2",
                        color: "#B91C1C",
                        border: "1px solid #FECACA",
                        borderRadius: "5px",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      <Trash2 size={13} /> Revoke
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
