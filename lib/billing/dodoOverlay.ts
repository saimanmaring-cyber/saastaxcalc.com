"use client";

export interface DodoOverlayCloseInfo {
  redirected: boolean;
  lastStatus?: "succeeded" | "failed" | "cancelled" | "pending";
}

export interface DodoOverlayCallbacks {
  onOpened?: () => void;
  onClosed?: (info: DodoOverlayCloseInfo) => void;
  onStatus?: (status: "succeeded" | "failed" | "cancelled" | "pending") => void;
  onError?: (message: string) => void;
  onExpired?: () => void;
}

interface DodoCheckoutEvent {
  event_type?: string;
  data?: {
    message?: string | { payment_method_type?: string; status?: string };
    status?: string;
  };
}

interface DodoCheckoutSdk {
  Initialize: (opts: {
    mode: "test" | "live";
    displayType?: "overlay" | "inline";
    onEvent: (event: DodoCheckoutEvent) => void;
  }) => void;
  Checkout: {
    open: (opts: {
      checkoutUrl: string;
      options?: {
        showTimer?: boolean;
        showSecurityBadge?: boolean;
        manualRedirect?: boolean;
      };
    }) => Promise<void> | void;
    close?: () => void;
    isOpen?: () => boolean;
  };
}

declare global {
  interface Window {
    DodoPaymentsCheckout?: {
      DodoPayments?: DodoCheckoutSdk;
    };
  }
}

const DODO_SDK_SRC =
  "https://cdn.jsdelivr.net/npm/dodopayments-checkout@2.1.1/dist/index.js";

let sdkLoadPromise: Promise<DodoCheckoutSdk | null> | null = null;
let initializedMode: "test" | "live" | null = null;
let activeCallbacks: DodoOverlayCallbacks = {};
let activeOpenFallbackTimer: number | null = null;
let activeSessionRedirected = false;
let activeSessionLastStatus: DodoOverlayCloseInfo["lastStatus"] = undefined;
let activeSessionClosedHandled = false;

function clearOpenFallbackTimer() {
  if (activeOpenFallbackTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(activeOpenFallbackTimer);
    activeOpenFallbackTimer = null;
  }
}

function normalizeEventStatus(raw?: string): DodoOverlayCloseInfo["lastStatus"] {
  const s = (raw || "").trim().toLowerCase();
  if (s === "succeeded" || s === "success" || s === "completed" || s === "paid") return "succeeded";
  if (s === "failed" || s === "declined" || s === "error") return "failed";
  if (s === "cancelled" || s === "canceled" || s === "abandoned") return "cancelled";
  if (s === "pending" || s === "processing") return "pending";
  return undefined;
}

function loadDodoSdk(): Promise<DodoCheckoutSdk | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.DodoPaymentsCheckout?.DodoPayments) {
    return Promise.resolve(window.DodoPaymentsCheckout.DodoPayments);
  }
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${DODO_SDK_SRC}"]`
    );
    const finish = () => {
      window.clearTimeout(timeout);
      const loaded = window.DodoPaymentsCheckout?.DodoPayments || null;
      if (!loaded) {
        sdkLoadPromise = null;
      }
      resolve(loaded);
    };

    const timeout = window.setTimeout(finish, 2200);

    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener("error", finish, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = DODO_SDK_SRC;
    script.async = true;
    script.onload = finish;
    script.onerror = finish;
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export function preloadDodoOverlaySdk(): void {
  if (typeof window === "undefined") return;
  void loadDodoSdk();
}

function isSafeDodoCheckoutUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.protocol === "https:" &&
      (host === "dodopayments.com" || host.endsWith(".dodopayments.com"))
    );
  } catch {
    return false;
  }
}

/**
 * Opens Dodo Payments Overlay (Modal) Checkout right on top of the current page
 * with a built-in session timer and security badge.
 * Automatically falls back to a clean same-tab redirect if the overlay SDK is blocked
 * (e.g. by an ad-blocker) or does not open within 3.5 seconds so the button never hangs.
 */
export async function openDodoOverlayCheckout(
  checkoutUrl: string,
  callbacks: DodoOverlayCallbacks = {}
): Promise<"overlay" | "redirect"> {
  if (!isSafeDodoCheckoutUrl(checkoutUrl)) {
    callbacks.onError?.("Invalid checkout link. Please refresh and try again.");
    return "redirect";
  }

  const mode: "test" | "live" = checkoutUrl.includes("test.checkout.dodopayments.com")
    ? "test"
    : "live";

  const sdk = await loadDodoSdk();
  if (!sdk || !sdk.Checkout?.open) {
    callbacks.onOpened?.();
    window.location.href = checkoutUrl;
    return "redirect";
  }

  activeCallbacks = callbacks;
  activeSessionRedirected = false;
  activeSessionLastStatus = undefined;
  activeSessionClosedHandled = false;
  clearOpenFallbackTimer();

  if (initializedMode !== mode) {
    try {
      sdk.Initialize({
        mode,
        displayType: "overlay",
        onEvent: (event: DodoCheckoutEvent) => {
          const type = event?.event_type || "";
          if (type === "checkout.opened" || type === "checkout.form_ready") {
            clearOpenFallbackTimer();
            activeCallbacks.onOpened?.();
          } else if (type === "checkout.redirect") {
            clearOpenFallbackTimer();
            activeSessionRedirected = true;
          } else if (type === "checkout.status") {
            const rawStatus =
              event?.data?.status ||
              (typeof event?.data?.message === "object" ? event.data.message?.status : undefined);
            const normalized = normalizeEventStatus(rawStatus);
            if (normalized) {
              activeSessionLastStatus = normalized;
              activeCallbacks.onStatus?.(normalized);
            }
          } else if (type === "checkout.closed") {
            clearOpenFallbackTimer();
            if (!activeSessionClosedHandled) {
              activeSessionClosedHandled = true;
              activeCallbacks.onClosed?.({
                redirected: activeSessionRedirected,
                lastStatus: activeSessionLastStatus,
              });
            }
          } else if (type === "checkout.link_expired") {
            clearOpenFallbackTimer();
            activeSessionClosedHandled = true;
            try {
              sdk.Checkout?.close?.();
            } catch {}
            activeCallbacks.onExpired?.();
          } else if (type === "checkout.error") {
            clearOpenFallbackTimer();
            activeSessionClosedHandled = true;
            try {
              sdk.Checkout?.close?.();
            } catch {}
            const msg =
              typeof event?.data?.message === "string"
                ? event.data.message
                : "Your payment couldn't be completed. Please try again.";
            activeCallbacks.onError?.(msg);
          }
        },
      });
      initializedMode = mode;
    } catch {
      callbacks.onOpened?.();
      window.location.href = checkoutUrl;
      return "redirect";
    }
  }

  // Strict 2.5s safety fallback: if the popup doesn't open (e.g. blocked by ad-blocker),
  // seamlessly redirect in the same tab so the button never freezes
  if (typeof window !== "undefined") {
    activeOpenFallbackTimer = window.setTimeout(() => {
      activeOpenFallbackTimer = null;
      activeSessionClosedHandled = true;
      try {
        sdk.Checkout?.close?.();
      } catch {}
      activeCallbacks.onOpened?.();
      window.location.href = checkoutUrl;
    }, 2500);
  }

  try {
    await sdk.Checkout.open({
      checkoutUrl,
      options: {
        showTimer: true,
        showSecurityBadge: true,
      },
    });
    return "overlay";
  } catch {
    clearOpenFallbackTimer();
    callbacks.onOpened?.();
    window.location.href = checkoutUrl;
    return "redirect";
  }
}
