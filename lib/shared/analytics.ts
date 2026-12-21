// Only known public routes are sent to analytics. URLs are never copied with query or fragment.
export const ANALYTICS_FRAME_ID = "safe-analytics-frame";

export function publicAnalyticsPath(pathname: string, host: string, allowedPaths: readonly string[]): string | null {
  const path = pathname === "/" ? "/" : pathname.replace(/\/+$/, "") + "/";
  if (/^app\.(saastaxcalc\.com|localhost)$/i.test(host)) {
    return path === "/signup/" ? path : null;
  }
  return allowedPaths.includes(path) ? path : null;
}

/** Never send account details; analytics must not block account creation. */
export function trackAnalyticsEvent(name: "sign_up" | "readiness_submit"): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const frame = document.getElementById(ANALYTICS_FRAME_ID) as HTMLIFrameElement | null;
  if (!frame?.contentWindow) {
    const gtag = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
    if (typeof gtag === "function") {
      return new Promise((resolve) => {
        const timer = window.setTimeout(resolve, 700);
        gtag("event", name, {
          ...(name === "sign_up" ? { method: "email" } : {}),
          event_callback: () => {
            window.clearTimeout(timer);
            resolve();
          },
          event_timeout: 700,
        });
      });
    }
    return Promise.resolve();
  }
  const target = frame.contentWindow;
  const nonce = `${Date.now()}-${Math.random()}`;
  return new Promise((resolve) => {
    const timer = window.setTimeout(done, 900);
    function done() {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve();
    }
    function onMessage(event: MessageEvent) {
      if (event.source === target && event.data?.channel === "safe-analytics-v1" && event.data?.type === "sent" && event.data?.nonce === nonce) done();
    }
    window.addEventListener("message", onMessage);
    try {
      target.postMessage({ channel: "safe-analytics-v1", type: "event", name, nonce }, "*");
    } catch {
      done();
    }
  });
}
