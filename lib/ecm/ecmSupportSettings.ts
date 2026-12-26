import crypto from "crypto";
import { redisGetJson, redisSetJson } from "@/lib/ecm/ecmRedisCache";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import {
  DEFAULT_QUICK_REPLIES,
  type SiteAnnouncement,
  type SiteAnnouncementTone,
  type SiteControls,
  type SupportAvailabilityState,
  type SupportDeskSettings,
  type SupportQuickReply,
  type UsSupportHoursInfo,
} from "@/lib/ecm/ecmSupportTypes";

export {
  DEFAULT_QUICK_REPLIES,
  type SiteAnnouncement,
  type SiteAnnouncementTone,
  type SiteControls,
  type SupportAvailabilityState,
  type SupportDeskSettings,
  type SupportQuickReply,
};

export const DEFAULT_SITE_ANNOUNCEMENT: SiteAnnouncement = {
  id: "ann_default",
  enabled: false,
  title: "",
  message: "",
  tone: "info",
  ctaLabel: "",
  ctaUrl: "",
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_SITE_CONTROLS: SiteControls = {
  signupsOpen: true,
  maintenanceMode: false,
  maintenanceMessage:
    "Scheduled maintenance is underway. Your saved certificates remain safe and accessible.",
  updatedAt: new Date().toISOString(),
};

const SETTINGS_REDIS_KEY = "ecm:support:desk_settings:v1";
const SETTINGS_DB_KEY = "support_desk_settings";
const SETTINGS_TTL_SEC = 60 * 60 * 24 * 30; // 30 days (read-through cache over Supabase)

let memorySettings: SupportDeskSettings = {
  availability: {
    isOnline: true,
    statusNote: "",
    updatedAt: new Date().toISOString(),
  },
  quickReplies: DEFAULT_QUICK_REPLIES,
  announcement: DEFAULT_SITE_ANNOUNCEMENT,
  siteControls: DEFAULT_SITE_CONTROLS,
};

function sanitizeQuickReplies(raw: unknown): SupportQuickReply[] {
  if (!Array.isArray(raw)) return DEFAULT_QUICK_REPLIES;
  const cleaned: SupportQuickReply[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const title = String(rec.title || "").trim().slice(0, 60);
    const body = String(rec.body || "").trim().slice(0, 1500);
    if (!title || !body) continue;
    const id =
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim().slice(0, 64)
        : `qr_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    cleaned.push({ id, title, body });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_QUICK_REPLIES;
}

function sanitizeCtaUrl(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
  if (!s) return "";
  if (s.startsWith("/")) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

function sanitizeTone(raw: unknown): SiteAnnouncementTone {
  return raw === "warning" || raw === "success" ? raw : "info";
}

function sanitizeAnnouncement(
  raw: unknown,
  fallback: SiteAnnouncement = DEFAULT_SITE_ANNOUNCEMENT
): SiteAnnouncement {
  if (!raw || typeof raw !== "object") return fallback;
  const rec = raw as Record<string, unknown>;
  return {
    id:
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim().slice(0, 64)
        : fallback.id || `ann_${Date.now()}`,
    enabled: typeof rec.enabled === "boolean" ? rec.enabled : fallback.enabled,
    title: typeof rec.title === "string" ? rec.title.trim().slice(0, 120) : fallback.title,
    message: typeof rec.message === "string" ? rec.message.trim().slice(0, 400) : fallback.message,
    tone: sanitizeTone(rec.tone ?? fallback.tone),
    ctaLabel:
      typeof rec.ctaLabel === "string"
        ? rec.ctaLabel.trim().slice(0, 48)
        : fallback.ctaLabel || "",
    ctaUrl:
      typeof rec.ctaUrl === "string"
        ? sanitizeCtaUrl(rec.ctaUrl)
        : fallback.ctaUrl || "",
    updatedAt:
      typeof rec.updatedAt === "string" ? rec.updatedAt : new Date().toISOString(),
  };
}

function sanitizeSiteControls(
  raw: unknown,
  fallback: SiteControls = DEFAULT_SITE_CONTROLS
): SiteControls {
  if (!raw || typeof raw !== "object") return fallback;
  const rec = raw as Record<string, unknown>;
  return {
    signupsOpen: typeof rec.signupsOpen === "boolean" ? rec.signupsOpen : fallback.signupsOpen,
    maintenanceMode:
      typeof rec.maintenanceMode === "boolean" ? rec.maintenanceMode : fallback.maintenanceMode,
    maintenanceMessage:
      typeof rec.maintenanceMessage === "string"
        ? rec.maintenanceMessage.trim().slice(0, 300)
        : fallback.maintenanceMessage,
    updatedAt:
      typeof rec.updatedAt === "string" ? rec.updatedAt : new Date().toISOString(),
  };
}

function normalizeSupportDeskSettings(
  raw: Partial<SupportDeskSettings> | null | undefined
): SupportDeskSettings {
  const avail = raw?.availability;
  return {
    availability: {
      isOnline: typeof avail?.isOnline === "boolean" ? avail.isOnline : true,
      statusNote: typeof avail?.statusNote === "string" ? avail.statusNote.slice(0, 140) : "",
      updatedAt:
        typeof avail?.updatedAt === "string" ? avail.updatedAt : new Date().toISOString(),
    },
    quickReplies: sanitizeQuickReplies(raw?.quickReplies),
    announcement: sanitizeAnnouncement(raw?.announcement),
    siteControls: sanitizeSiteControls(raw?.siteControls),
  };
}

async function readSettingsFromSupabase(): Promise<SupportDeskSettings | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_site_settings?key=eq.${encodeURIComponent(SETTINGS_DB_KEY)}&select=settings_json&limit=1`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const rows = (await res.json().catch(() => [])) as Array<{
      settings_json?: Partial<SupportDeskSettings> | null;
    }>;
    const stored = rows?.[0]?.settings_json;
    if (!stored || typeof stored !== "object") return null;
    return normalizeSupportDeskSettings(stored);
  } catch {
    return null;
  }
}

async function writeSettingsToSupabase(next: SupportDeskSettings): Promise<boolean> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_site_settings?on_conflict=key`,
      {
        method: "POST",
        headers: { ...cfg.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          key: SETTINGS_DB_KEY,
          settings_json: next,
          updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) {
      // 404/PGRST205 is expected only before the migration is applied; log other failures
      if (res.status !== 404) {
        console.warn(`[site-settings] Supabase persistence failed (HTTP ${res.status}).`);
      }
      return false;
    }
    return true;
  } catch (err) {
    console.warn(
      "[site-settings] Supabase persistence error:",
      err instanceof Error ? err.message : String(err)
    );
    return false;
  }
}

async function persistSupportDeskSettings(next: SupportDeskSettings): Promise<SupportDeskSettings> {
  memorySettings = next;
  await Promise.all([
    writeSettingsToSupabase(next),
    redisSetJson(SETTINGS_REDIS_KEY, next, SETTINGS_TTL_SEC),
  ]);
  return next;
}

export async function getSupportDeskSettings(): Promise<SupportDeskSettings> {
  const cached = await redisGetJson<Partial<SupportDeskSettings>>(SETTINGS_REDIS_KEY);
  if (cached && typeof cached === "object") {
    const merged = normalizeSupportDeskSettings(cached);
    memorySettings = merged;
    return merged;
  }

  const fromDb = await readSettingsFromSupabase();
  if (fromDb) {
    memorySettings = fromDb;
    await redisSetJson(SETTINGS_REDIS_KEY, fromDb, SETTINGS_TTL_SEC);
    return fromDb;
  }

  return memorySettings;
}

async function loadAuthoritativeSettings(): Promise<SupportDeskSettings> {
  const fromDb = await readSettingsFromSupabase();
  if (fromDb) {
    memorySettings = fromDb;
    return fromDb;
  }
  return getSupportDeskSettings();
}

export async function saveSupportDeskAvailability(params: {
  isOnline: boolean;
  statusNote?: string;
}): Promise<SupportDeskSettings> {
  const current = await loadAuthoritativeSettings();
  const next: SupportDeskSettings = {
    ...current,
    availability: {
      isOnline: Boolean(params.isOnline),
      statusNote:
        typeof params.statusNote === "string"
          ? params.statusNote.trim().slice(0, 140)
          : current.availability.statusNote,
      updatedAt: new Date().toISOString(),
    },
  };
  return persistSupportDeskSettings(next);
}

export async function saveSupportQuickReplies(
  quickReplies: SupportQuickReply[]
): Promise<SupportDeskSettings> {
  const current = await loadAuthoritativeSettings();
  const next: SupportDeskSettings = {
    ...current,
    quickReplies: sanitizeQuickReplies(quickReplies),
  };
  return persistSupportDeskSettings(next);
}

export async function saveSiteControlsAndAnnouncement(params: {
  announcement?: Partial<SiteAnnouncement>;
  siteControls?: Partial<SiteControls>;
  availability?: Partial<SupportAvailabilityState>;
}): Promise<SupportDeskSettings> {
  const current = await loadAuthoritativeSettings();
  const nowIso = new Date().toISOString();
  const nextAnnouncement = params.announcement
    ? sanitizeAnnouncement(
        {
          ...(current.announcement || DEFAULT_SITE_ANNOUNCEMENT),
          ...params.announcement,
          updatedAt: nowIso,
        },
        current.announcement || DEFAULT_SITE_ANNOUNCEMENT
      )
    : current.announcement || DEFAULT_SITE_ANNOUNCEMENT;

  const nextControls = params.siteControls
    ? sanitizeSiteControls(
        {
          ...(current.siteControls || DEFAULT_SITE_CONTROLS),
          ...params.siteControls,
          updatedAt: nowIso,
        },
        current.siteControls || DEFAULT_SITE_CONTROLS
      )
    : current.siteControls || DEFAULT_SITE_CONTROLS;

  const nextAvailability: SupportAvailabilityState = params.availability
    ? {
        isOnline:
          typeof params.availability.isOnline === "boolean"
            ? params.availability.isOnline
            : current.availability.isOnline,
        statusNote:
          typeof params.availability.statusNote === "string"
            ? params.availability.statusNote.trim().slice(0, 140)
            : current.availability.statusNote,
        updatedAt: nowIso,
      }
    : current.availability;

  const next: SupportDeskSettings = {
    ...current,
    availability: nextAvailability,
    announcement: nextAnnouncement,
    siteControls: nextControls,
  };
  return persistSupportDeskSettings(next);
}

export function buildCustomerSupportStatus(
  availability: SupportAvailabilityState
): UsSupportHoursInfo {
  if (availability.isOnline) {
    return {
      isOnline: true,
      currentUsTimeLabel: "Live now",
      hoursLabel: "Support Online",
      statusHeadline: "Support Online",
      statusSubtext:
        availability.statusNote ||
        "We're at the desk right now — send a live chat or ticket",
    };
  }
  return {
    isOnline: false,
    currentUsTimeLabel: "Away",
    hoursLabel: "Support Away",
    statusHeadline: "Support Away",
    statusSubtext:
      availability.statusNote ||
      "Leave a message anytime — we'll reply by email as soon as we're back",
  };
}
