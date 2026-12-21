/**
 * One-shot brand reveal signal.
 *
 * The reveal used to be state inside the login/signup pages, which meant the animation had to
 * finish *before* navigating — so any slow route change left the user on the auth page staring
 * at a half-finished animation. Instead the auth pages now fire this store and navigate
 * immediately; a host mounted in the exemptions layout owns the overlay, survives the route
 * change, and removes it after an exact, self-measured duration.
 */

export type BrandRevealPayload = {
  title: string;
  subtitle: string;
  durationMs?: number;
};

type BrandRevealState = { id: number; payload: BrandRevealPayload } | null;

let state: BrandRevealState = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

const STORAGE_KEY = "st_ecm_brand_reveal_v1";

function readStoredReveal(): BrandRevealState {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id: number; payload: BrandRevealPayload; expiresAt: number };
    if (!parsed?.payload || typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { id: parsed.id, payload: parsed.payload };
  } catch {
    return null;
  }
}

/** Start the reveal. Safe to call more than once; the latest call wins. */
export function playBrandReveal(payload: BrandRevealPayload): number {
  state = { id: nextId++, payload };
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ id: state.id, payload, expiresAt: Date.now() + 10000 })
      );
    } catch {}
  }
  emit();
  return state.id;
}

/** Stop the reveal early (used by the host once its timer fires). */
export function clearBrandReveal(): void {
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
  }
  if (state === null) return;
  state = null;
  emit();
}

export function subscribeBrandReveal(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getBrandReveal(): BrandRevealState {
  if (state === null) {
    state = readStoredReveal();
  }
  return state;
}

export function getServerBrandReveal(): BrandRevealState {
  return null;
}
