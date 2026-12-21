"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Headphones,
  Megaphone,
  Power,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  SiteAnnouncement,
  SiteAnnouncementTone,
  SiteControls,
  SupportAvailabilityState,
  SupportDeskSettings,
} from "@/lib/ecm/ecmSupportTypes";

export function FounderSiteControlsPage({
  siteSettings,
  busyAction,
  onRunAction,
}: {
  siteSettings?: SupportDeskSettings;
  busyAction: boolean;
  onRunAction: (payload: Record<string, unknown>, successMsg: string) => Promise<boolean>;
}) {
  const [supportOnline, setSupportOnline] = useState(
    siteSettings?.availability.isOnline ?? true
  );
  const [supportNote, setSupportNote] = useState(
    siteSettings?.availability.statusNote ?? ""
  );

  const [signupsOpen, setSignupsOpen] = useState(
    siteSettings?.siteControls?.signupsOpen ?? true
  );
  const [maintenanceMode, setMaintenanceMode] = useState(
    siteSettings?.siteControls?.maintenanceMode ?? false
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    siteSettings?.siteControls?.maintenanceMessage ??
      "Scheduled maintenance is underway. Your saved certificates remain safe and accessible."
  );

  const [annEnabled, setAnnEnabled] = useState(
    siteSettings?.announcement?.enabled ?? false
  );
  const [annTone, setAnnTone] = useState<SiteAnnouncementTone>(
    siteSettings?.announcement?.tone ?? "info"
  );
  const [annTitle, setAnnTitle] = useState(
    siteSettings?.announcement?.title ?? ""
  );
  const [annMessage, setAnnMessage] = useState(
    siteSettings?.announcement?.message ?? ""
  );
  const [annCtaLabel, setAnnCtaLabel] = useState(
    siteSettings?.announcement?.ctaLabel ?? ""
  );
  const [annCtaUrl, setAnnCtaUrl] = useState(
    siteSettings?.announcement?.ctaUrl ?? ""
  );

  const settingsSnapshotKey = useMemo(() => {
    if (!siteSettings) return "";
    return JSON.stringify([
      siteSettings.availability.isOnline,
      siteSettings.availability.statusNote || "",
      siteSettings.siteControls?.signupsOpen ?? true,
      siteSettings.siteControls?.maintenanceMode ?? false,
      siteSettings.siteControls?.maintenanceMessage ?? "",
      siteSettings.announcement?.enabled ?? false,
      siteSettings.announcement?.tone ?? "info",
      siteSettings.announcement?.title ?? "",
      siteSettings.announcement?.message ?? "",
      siteSettings.announcement?.ctaLabel ?? "",
      siteSettings.announcement?.ctaUrl ?? "",
    ]);
  }, [siteSettings]);
  const lastSyncedSnapshotRef = useRef<string>(settingsSnapshotKey);

  useEffect(() => {
    if (!siteSettings || !settingsSnapshotKey) return;
    if (lastSyncedSnapshotRef.current === settingsSnapshotKey) return;
    lastSyncedSnapshotRef.current = settingsSnapshotKey;
    setSupportOnline(siteSettings.availability.isOnline);
    setSupportNote(siteSettings.availability.statusNote || "");
    if (siteSettings.siteControls) {
      setSignupsOpen(siteSettings.siteControls.signupsOpen);
      setMaintenanceMode(siteSettings.siteControls.maintenanceMode);
      setMaintenanceMessage(siteSettings.siteControls.maintenanceMessage);
    }
    if (siteSettings.announcement) {
      setAnnEnabled(siteSettings.announcement.enabled);
      setAnnTone(siteSettings.announcement.tone);
      setAnnTitle(siteSettings.announcement.title);
      setAnnMessage(siteSettings.announcement.message);
      setAnnCtaLabel(siteSettings.announcement.ctaLabel || "");
      setAnnCtaUrl(siteSettings.announcement.ctaUrl || "");
    }
  }, [siteSettings, settingsSnapshotKey]);

  const tonePalette: Record<
    SiteAnnouncementTone,
    { bg: string; border: string; text: string; badge: string }
  > = {
    info: { bg: "#f0f4ea", border: "#cdd8bf", text: "#17231d", badge: "#17231d" },
    success: { bg: "#eaf4ec", border: "#b8dabf", text: "#15492b", badge: "#1c6b3d" },
    warning: { bg: "#fdf3ee", border: "#ecc2b5", text: "#7e2d18", badge: "#c96b4b" },
  };
  const previewColors = tonePalette[annTone];

  const handleSaveAll = (overrideAnnouncement?: Partial<SiteAnnouncement>) => {
    const nextAnn: Partial<SiteAnnouncement> = {
      id: `ann_${Date.now()}`,
      enabled: annEnabled,
      tone: annTone,
      title: annTitle.trim(),
      message: annMessage.trim(),
      ctaLabel: annCtaLabel.trim(),
      ctaUrl: annCtaUrl.trim(),
      ...overrideAnnouncement,
    };
    const nextControls: Partial<SiteControls> = {
      signupsOpen,
      maintenanceMode,
      maintenanceMessage: maintenanceMessage.trim(),
    };
    const nextAvail: Partial<SupportAvailabilityState> = {
      isOnline: supportOnline,
      statusNote: supportNote.trim(),
    };

    void onRunAction(
      {
        action: "save_site_controls",
        announcement: nextAnn,
        siteControls: nextControls,
        availability: nextAvail,
      },
      overrideAnnouncement?.enabled === false
        ? "Cleared the live customer announcement."
        : "Published live site controls & announcement."
    );
  };

  return (
    <>
      <div className="stc-adm-page-head">
        <div>
          <h1 className="stc-adm-h1">Live Site Controls &amp; Announcements</h1>
          <p className="stc-adm-sub">
            Publish banners to every customer dashboard, toggle support availability, or pause new signups
          </p>
        </div>
        <button
          type="button"
          disabled={busyAction}
          className="stc-adm-btn-primary"
          onClick={() => handleSaveAll()}
        >
          <CheckCircle2 size={14} /> {busyAction ? "Saving…" : "Publish Live Changes"}
        </button>
      </div>

      <div className="stc-c360-2col">
        {/* Left: Customer Dashboard Announcement Publisher */}
        <div className="stc-adm-card">
          <div className="stc-adm-card-head">
            <span className="stc-adm-card-title">
              <Megaphone size={14} /> Customer Dashboard Announcement
            </span>
            <span className={`stc-adm-pill ${annEnabled ? "tone-green" : "tone-neutral"}`}>
              {annEnabled ? "Live on dashboards" : "Hidden"}
            </span>
          </div>

          <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 9, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={annEnabled}
                onChange={(e) => setAnnEnabled(e.target.checked)}
              />
              Show announcement banner at the top of every customer dashboard
            </label>

            <div className="stc-adm-form-2col">
              <div className="stc-adm-field">
                <label className="stc-adm-label">Banner tone</label>
                <select
                  className="stc-adm-select"
                  value={annTone}
                  onChange={(e) => setAnnTone(e.target.value as SiteAnnouncementTone)}
                >
                  <option value="info">Sage Info (New feature / tip)</option>
                  <option value="success">Green Success (Update / milestone)</option>
                  <option value="warning">Terracotta Alert (Important notice)</option>
                </select>
              </div>
              <div className="stc-adm-field">
                <label className="stc-adm-label">Headline (short)</label>
                <input
                  className="stc-adm-input"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="New: Bulk ZIP Audit Export is live"
                />
              </div>
            </div>

            <div className="stc-adm-field">
              <label className="stc-adm-label">Message</label>
              <textarea
                rows={3}
                className="stc-adm-textarea"
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Share a short update, deadline reminder, or helpful tip for customers…"
              />
            </div>

            <div className="stc-adm-form-2col">
              <div className="stc-adm-field">
                <label className="stc-adm-label">Button label (optional)</label>
                <input
                  className="stc-adm-input"
                  value={annCtaLabel}
                  onChange={(e) => setAnnCtaLabel(e.target.value)}
                  placeholder="Read guide"
                />
              </div>
              <div className="stc-adm-field">
                <label className="stc-adm-label">Button link (optional)</label>
                <input
                  className="stc-adm-input"
                  value={annCtaUrl}
                  onChange={(e) => setAnnCtaUrl(e.target.value)}
                  placeholder="/exemption-certificates/ or https://..."
                />
              </div>
            </div>

            {/* Live Visual Preview */}
            <div style={{ marginTop: 4 }}>
              <div className="stc-adm-label" style={{ marginBottom: 6 }}>
                Live Customer Preview
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: previewColors.bg,
                  border: `1px solid ${previewColors.border}`,
                  color: previewColors.text,
                  fontSize: 12.5,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Sparkles size={14} color={previewColors.badge} />
                  <strong>{annTitle.trim() || "Announcement headline"}</strong>
                  <span>{annMessage.trim() || "Your message appears here for signed-in customers."}</span>
                </div>
                {annCtaLabel.trim() && (
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: previewColors.badge,
                      color: "#fafbf7",
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    {annCtaLabel.trim()}
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
              <button
                type="button"
                disabled={busyAction}
                className="stc-adm-btn-primary"
                onClick={() => handleSaveAll()}
              >
                <Megaphone size={13} /> Publish Announcement
              </button>
              {annEnabled && (
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-secondary"
                  onClick={() => {
                    setAnnEnabled(false);
                    handleSaveAll({ enabled: false });
                  }}
                >
                  <Trash2 size={13} /> Clear Banner
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Platform Switches & Support Availability */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                <Power size={14} /> Signups &amp; Maintenance Switches
              </span>
              <span className={`stc-adm-pill ${signupsOpen ? "tone-green" : "tone-red"}`}>
                {signupsOpen ? "Signups Open" : "Signups Paused"}
              </span>
            </div>
            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="stc-adm-list-row">
                <div>
                  <div style={{ fontWeight: 700, color: "#111a16" }}>Allow New Account Signups</div>
                  <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                    Turn off to temporarily pause new 14-day trial registrations
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={signupsOpen}
                  onChange={(e) => setSignupsOpen(e.target.checked)}
                />
              </div>

              <div className="stc-adm-list-row">
                <div>
                  <div style={{ fontWeight: 700, color: "#111a16", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <AlertTriangle size={13} color={maintenanceMode ? "#c96b4b" : "#5b685c"} />
                    Maintenance Notice Banner
                  </div>
                  <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                    Shows a polite maintenance bar across customer dashboards
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                />
              </div>

              {maintenanceMode && (
                <div className="stc-adm-field">
                  <label className="stc-adm-label">Maintenance notice text</label>
                  <textarea
                    rows={2}
                    className="stc-adm-textarea"
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                <Headphones size={14} /> Support Desk Availability
              </span>
              <span className={`stc-adm-pill ${supportOnline ? "tone-green" : "tone-amber"}`}>
                {supportOnline ? "Online · Live" : "Away · Email"}
              </span>
            </div>
            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={supportOnline}
                  onChange={(e) => setSupportOnline(e.target.checked)}
                />
                Show &ldquo;Support Online&rdquo; to customers in their Support Center
              </label>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Custom status note (optional)</label>
                <input
                  className="stc-adm-input"
                  value={supportNote}
                  onChange={(e) => setSupportNote(e.target.value)}
                  placeholder="e.g. Back at 9 AM ET — replies sent to your inbox"
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 4 }}>
                <span style={{ fontSize: 11.5, color: "#5b685c", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <ShieldCheck size={13} color="#175c34" /> Syncs instantly across Vercel
                </span>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-primary stc-adm-btn-sm"
                  onClick={() => handleSaveAll()}
                >
                  Save Controls
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
