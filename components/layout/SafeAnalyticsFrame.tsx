"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { publicAnalyticsPath } from "@/lib/shared/analytics";

interface SafeAnalyticsFrameProps {
  measurementId?: string;
  allowedPaths: readonly string[];
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GTAG_SCRIPT_ID = "saastaxcalc-gtag-js";

export default function SafeAnalyticsFrame({
  measurementId,
  allowedPaths,
}: SafeAnalyticsFrameProps) {
  const pathname = usePathname() || "/";
  const initializedRef = useRef(false);
  const lastLocationRef = useRef<string | null>(null);

  const validId =
    measurementId && /^G-[A-Z0-9]+$/.test(measurementId.trim())
      ? measurementId.trim()
      : null;

  useEffect(() => {
    if (!validId || typeof window === "undefined") return;

    const safePath = publicAnalyticsPath(pathname, window.location.hostname, allowedPaths);
    if (!safePath) return;

    const location = `${window.location.origin}${safePath}`;

    if (!initializedRef.current) {
      initializedRef.current = true;
      window.dataLayer = window.dataLayer || [];
      if (typeof window.gtag !== "function") {
        window.gtag = function gtag() {
          // gtag.js requires the Arguments object rather than a plain Array.
          // eslint-disable-next-line prefer-rest-params
          window.dataLayer?.push(arguments);
        };
      }

      if (!document.getElementById(GTAG_SCRIPT_ID)) {
        const script = document.createElement("script");
        script.id = GTAG_SCRIPT_ID;
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(validId)}`;
        document.head.appendChild(script);
      }

      window.gtag("js", new Date());
      window.gtag("config", validId, {
        send_page_view: false,
        page_location: location,
      });
    }

    if (lastLocationRef.current === location) return;
    const previousLocation = lastLocationRef.current || "";
    lastLocationRef.current = location;

    window.gtag?.("event", "page_view", {
      page_location: location,
      page_title: document.title || "SaaSTaxCalc",
      ...(previousLocation ? { page_referrer: previousLocation } : {}),
    });
  }, [allowedPaths, pathname, validId]);

  return null;
}
