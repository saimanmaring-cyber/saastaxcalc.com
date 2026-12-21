"use client";

import { clearWorkspaceCacheOnLogout, getActiveOrg } from "@/lib/ecm/ecmSession";

const AUTH_FLAG_COOKIE_NAME = "ecm_auth_flag";
const LOGOUT_CHANNEL_NAME = "st_ecm_auth_sync_v1";
const LOGOUT_STORAGE_SIGNAL_KEY = "st_ecm_logout_signal_v1";
const ACTIVE_ORG_STORAGE_KEY = "st_ecm_active_org_v1";

export type ServerSessionCheckResult = "alive" | "logged_out" | "transient_error";

/**
 * Reads the lightweight non-HttpOnly companion cookie (`ecm_auth_flag=1`) locally
 * in 0ms with zero network requests. When a user clears browser cookies/history,
 * this immediately flips to false.
 */
export function hasClientAuthFlagCookie(): boolean {
  if (typeof document === "undefined") return true;
  const raw = document.cookie || "";
  if (!raw) return false;
  const parts = raw.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed === `${AUTH_FLAG_COOKIE_NAME}=1`) {
      return true;
    }
  }
  return false;
}

/**
 * Returns the clean login URL for the current host (app subdomain vs main domain).
 */
export function getLoginRedirectUrl(reason?: string): string {
  if (typeof window === "undefined") return "/exemptions/login/";
  const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
  const basePath = isAppHost ? "/login/" : "/exemptions/login/";
  return reason ? `${basePath}?reason=${encodeURIComponent(reason)}` : basePath;
}

/**
 * Broadcasts an explicit logout signal to all other open tabs in the same browser.
 * Strictly isolated to the current user's browser — never affects other users or devices.
 */
export function broadcastLogoutSignal(): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(LOGOUT_CHANNEL_NAME);
      ch.postMessage({ type: "LOGOUT", ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
  try {
    window.localStorage.setItem(LOGOUT_STORAGE_SIGNAL_KEY, String(Date.now()));
    window.localStorage.removeItem(LOGOUT_STORAGE_SIGNAL_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Verifies with `/api/ecm/session/` whether the HttpOnly session cookie is still valid.
 *
 * Safety contract:
 * - Returns "logged_out" ONLY when the server explicitly confirms the session is invalid
 *   (HTTP 401 or `{ ok: true, authenticated: false }`).
 * - Returns "transient_error" on 5xx, offline, or timeouts so active users are NEVER
 *   accidentally kicked out during brief Wi-Fi drops or server hiccups.
 */
export async function verifyServerSessionAlive(
  fetchImpl: typeof fetch = fetch
): Promise<ServerSessionCheckResult> {
  try {
    const res = await fetchImpl("/api/ecm/session/", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined,
    });
    if (res.status === 401) {
      return "logged_out";
    }
    if (!res.ok) {
      return "transient_error";
    }
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      authenticated?: boolean;
    } | null;
    if (!data || data.ok === false) {
      return "transient_error";
    }
    return data.authenticated ? "alive" : "logged_out";
  } catch {
    return "transient_error";
  }
}

export interface SessionLivenessGuardOptions {
  /** Return true when running inside the public demo (/try) or local demo org. */
  isDemoOrLocal: () => boolean;
  /** Invoked at most once when logout is confirmed. */
  onForceLogout: (reason: "cleared" | "expired" | "other_tab") => void;
}

/**
 * Starts a 4-layer, zero-spam session liveness guard for authenticated workspaces:
 * 1. Zero-cost local watch on `ecm_auth_flag` cookie & saved active org (on click, keydown, focus, visibility, and 1s tick).
 * 2. Single deduplicated server confirmation before logging out (zero false logouts on network blips).
 * 3. Instant cross-tab logout via BroadcastChannel + storage events (same browser only).
 * 4. Periodic server re-check when returning to a tab after >30s away (catches password changes / revocations).
 */
export function startSessionLivenessGuard(options: SessionLivenessGuardOptions): () => void {
  if (typeof window === "undefined") return () => {};

  let stopped = false;
  let triggeredLogout = false;
  let inFlightCheck: Promise<void> | null = null;
  let lastTransientErrorAt = 0;
  let lastServerAliveAt = Date.now();
  let lastInteractionCheckAt = 0;
  let lastLocalOrgOnlyCheckAt = 0;

  const TRANSIENT_COOLDOWN_MS = 3500;
  const INTERACTION_THROTTLE_MS = 300;
  const LOCAL_ORG_ONLY_COOLDOWN_MS = 10_000;
  const RETURN_TO_TAB_RECHECK_MS = 30_000;

  const triggerLogout = (reason: "cleared" | "expired" | "other_tab") => {
    if (stopped || triggeredLogout || options.isDemoOrLocal()) return;
    triggeredLogout = true;
    clearWorkspaceCacheOnLogout();
    if (reason !== "other_tab") {
      broadcastLogoutSignal();
    }
    options.onForceLogout(reason);
  };

  const confirmWithServer = (reasonIfDead: "cleared" | "expired") => {
    if (stopped || triggeredLogout || options.isDemoOrLocal()) return;
    if (inFlightCheck) return;
    const now = Date.now();
    if (now - lastTransientErrorAt < TRANSIENT_COOLDOWN_MS) return;

    inFlightCheck = verifyServerSessionAlive()
      .then((status) => {
        if (stopped || triggeredLogout) return;
        if (status === "logged_out") {
          triggerLogout(reasonIfDead);
        } else if (status === "alive") {
          lastServerAliveAt = Date.now();
        } else {
          lastTransientErrorAt = Date.now();
        }
      })
      .finally(() => {
        inFlightCheck = null;
      });
  };

  const checkLocalSignals = (forceServerCheckIfStale = false) => {
    if (stopped || triggeredLogout || options.isDemoOrLocal()) return;

    const cookieAlive = hasClientAuthFlagCookie();
    const localOrgAlive = Boolean(getActiveOrg());

    // Instant detection: if auth cookie was cleared, confirm with server immediately
    if (!cookieAlive) {
      confirmWithServer("cleared");
      return;
    }

    // If only localStorage was wiped while the auth cookie is still present,
    // verify with the server at most once per 10s to avoid unnecessary polling
    if (!localOrgAlive) {
      const now = Date.now();
      if (now - lastLocalOrgOnlyCheckAt >= LOCAL_ORG_ONLY_COOLDOWN_MS) {
        lastLocalOrgOnlyCheckAt = now;
        confirmWithServer("cleared");
      }
      return;
    }

    // If returning to the tab after being away, quietly verify session wasn't revoked elsewhere
    if (forceServerCheckIfStale && Date.now() - lastServerAliveAt >= RETURN_TO_TAB_RECHECK_MS) {
      confirmWithServer("expired");
    }
  };

  const onUserInteraction = () => {
    const now = Date.now();
    if (now - lastInteractionCheckAt < INTERACTION_THROTTLE_MS) return;
    lastInteractionCheckAt = now;
    checkLocalSignals(false);
  };

  const onFocusOrVisible = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    checkLocalSignals(true);
  };

  const onPageShow = () => {
    checkLocalSignals(true);
  };

  const onStorage = (ev: StorageEvent) => {
    if (stopped || triggeredLogout || options.isDemoOrLocal()) return;
    // Another tab explicitly logged out
    if (ev.key === LOGOUT_STORAGE_SIGNAL_KEY && ev.newValue) {
      triggerLogout("other_tab");
      return;
    }
    // Browser site data was cleared (`ev.key === null`) or active org was removed
    if (ev.key === null || (ev.key === ACTIVE_ORG_STORAGE_KEY && !ev.newValue)) {
      confirmWithServer("cleared");
    }
  };

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(LOGOUT_CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent) => {
        if (ev?.data?.type === "LOGOUT") {
          triggerLogout("other_tab");
        }
      };
    }
  } catch {
    channel = null;
  }

  window.addEventListener("pointerdown", onUserInteraction, { passive: true, capture: true });
  window.addEventListener("keydown", onUserInteraction, { passive: true, capture: true });
  window.addEventListener("focus", onFocusOrVisible);
  window.addEventListener("pageshow", onPageShow);
  document.addEventListener("visibilitychange", onFocusOrVisible);
  window.addEventListener("storage", onStorage);

  // Fast 1-second local-only heartbeat (0 network requests while signed in)
  const localInterval = window.setInterval(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    checkLocalSignals(false);
  }, 1000);

  return () => {
    stopped = true;
    window.removeEventListener("pointerdown", onUserInteraction, { capture: true });
    window.removeEventListener("keydown", onUserInteraction, { capture: true });
    window.removeEventListener("focus", onFocusOrVisible);
    window.removeEventListener("pageshow", onPageShow);
    document.removeEventListener("visibilitychange", onFocusOrVisible);
    window.removeEventListener("storage", onStorage);
    window.clearInterval(localInterval);
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
    }
  };
}
