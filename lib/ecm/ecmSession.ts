import { EcmUserAccount, EcmWorkspaceState } from "@/lib/ecm/ecmTypes";

const PROFILES_KEY = "st_ecm_profiles_v1";
const ACTIVE_ORG_KEY = "st_ecm_active_org_v1";
const WORKSPACE_PREFIX = "st_ecm_workspace_v1_";
const STORAGE_MODE_KEY = "st_ecm_storage_mode_v1";

function isSessionOnlyMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(STORAGE_MODE_KEY) === "session";
  } catch {
    return false;
  }
}

function getActiveStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return isSessionOnlyMode() ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function purgeStorageKeys(storage: Storage | null) {
  if (!storage) return;
  try {
    storage.removeItem(PROFILES_KEY);
    storage.removeItem(ACTIVE_ORG_KEY);
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(WORKSPACE_PREFIX)) toRemove.push(k);
    }
    for (const k of toRemove) {
      storage.removeItem(k);
    }
  } catch {
    // Ignore storage removal errors in restricted browser contexts
  }
}

/**
 * Configures where client-side org/workspace cache is stored for the current login.
 * - rememberMe = false -> uses sessionStorage (clears when browser closes) and purges localStorage cache.
 * - rememberMe = true  -> uses localStorage (persists across restarts) and purges temporary sessionStorage cache.
 */
export function setSessionPersistence(rememberMe: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (rememberMe) {
      window.sessionStorage.removeItem(STORAGE_MODE_KEY);
      purgeStorageKeys(window.sessionStorage);
    } else {
      window.sessionStorage.setItem(STORAGE_MODE_KEY, "session");
      purgeStorageKeys(window.localStorage);
    }
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(prefix === "req" ? 16 : 8);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    if (prefix === "req") throw new Error("Secure randomness is required to create an upload link.");
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `${prefix}_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function listStoredOrgs(): EcmUserAccount[] {
  const storage = getActiveStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(PROFILES_KEY);
    return raw ? (JSON.parse(raw) as EcmUserAccount[]) : [];
  } catch {
    return [];
  }
}

export function getActiveOrg(): EcmUserAccount | null {
  const storage = getActiveStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACTIVE_ORG_KEY);
    return raw ? (JSON.parse(raw) as EcmUserAccount) : null;
  } catch {
    return null;
  }
}

export function clearWorkspaceCacheOnLogout() {
  if (typeof window === "undefined") return;
  try { purgeStorageKeys(window.localStorage); } catch { /* storage unavailable */ }
  try { purgeStorageKeys(window.sessionStorage); window.sessionStorage.removeItem(STORAGE_MODE_KEY); } catch { /* storage unavailable */ }
}

export function clearActiveOrg() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_ORG_KEY);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(ACTIVE_ORG_KEY);
    if (window.sessionStorage.getItem(STORAGE_MODE_KEY) === "session") {
      purgeStorageKeys(window.sessionStorage);
      window.sessionStorage.removeItem(STORAGE_MODE_KEY);
    }
  } catch {
    // ignore
  }
}

export function listEntitiesForUser(ownerEmail: string): EcmUserAccount[] {
  const clean = ownerEmail.trim().toLowerCase();
  if (!clean) return [];
  return listStoredOrgs()
    .filter((o) => (o.parentEmail || o.email).trim().toLowerCase() === clean)
    .sort((a, b) => {
      if (a.isPrimaryEntity && !b.isPrimaryEntity) return -1;
      if (!a.isPrimaryEntity && b.isPrimaryEntity) return 1;
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    });
}

function safeSetStorage(key: string, value: string): boolean {
  const storage = getActiveStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function saveOrgProfile(org: EcmUserAccount) {
  if (typeof window === "undefined") return;
  const all = listStoredOrgs().filter((o) => o.id !== org.id);
  safeSetStorage(PROFILES_KEY, JSON.stringify([...all, org]));
  safeSetStorage(ACTIVE_ORG_KEY, JSON.stringify(org));
}

export function deleteOrgProfile(orgId: string) {
  if (typeof window === "undefined") return;
  const all = listStoredOrgs().filter((o) => o.id !== orgId);
  safeSetStorage(PROFILES_KEY, JSON.stringify(all));
  try {
    getActiveStorage()?.removeItem(`${WORKSPACE_PREFIX}${orgId}`);
  } catch {
    // Ignore storage removal errors in restricted browser contexts
  }
}

export function setActiveOrg(org: EcmUserAccount) {
  if (typeof window === "undefined") return;
  safeSetStorage(ACTIVE_ORG_KEY, JSON.stringify(org));
}

export function readOrgWorkspace(orgId: string): EcmWorkspaceState | null {
  const storage = getActiveStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${WORKSPACE_PREFIX}${orgId}`);
    return raw ? (JSON.parse(raw) as EcmWorkspaceState) : null;
  } catch {
    return null;
  }
}

export function writeOrgWorkspace(ws: EcmWorkspaceState) {
  if (typeof window === "undefined") return;
  const storageKey = `${WORKSPACE_PREFIX}${ws.org.id}`;

  // Never persist inline certificate data: URLs in browser storage (real files live in cloud storage)
  const compactWs: EcmWorkspaceState = {
    ...ws,
    customers: (ws.customers || []).map((c) => ({
      ...c,
      certificate: c.certificate
        ? {
            ...c.certificate,
            fileDataUrl: c.certificate.fileDataUrl?.startsWith("data:")
              ? undefined
              : c.certificate.fileDataUrl,
          }
        : undefined,
      certificates: c.certificates?.map((cert) => ({
        ...cert,
        fileDataUrl: cert.fileDataUrl?.startsWith("data:") ? undefined : cert.fileDataUrl,
      })),
    })),
  };
  safeSetStorage(storageKey, JSON.stringify(compactWs));
}
