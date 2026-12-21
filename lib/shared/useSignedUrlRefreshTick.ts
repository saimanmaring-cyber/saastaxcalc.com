"use client";

import { useEffect, useState } from "react";
import { msUntilSignedUrlRefresh } from "@/lib/ecm/ecmSignedUrl";

/**
 * Returns a counter that increments shortly before `url` (a signed storage URL) expires.
 *
 * Add the counter to the dependency list of the effect that resolves the URL: when it
 * ticks, the effect re-runs, sees the old URL is no longer usable and fetches a fresh one.
 * This keeps a certificate preview that has been open for a long time downloadable without
 * the user having to close and reopen it. Inline (data:/blob:) URLs never tick.
 */
export function useSignedUrlRefreshTick(url: string | null | undefined): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const delay = msUntilSignedUrlRefresh(url);
    if (delay === null) return;
    // Never spin: wait at least a second even when the URL is already past its margin.
    const timer = window.setTimeout(() => setTick((n) => n + 1), Math.max(1000, delay));
    return () => window.clearTimeout(timer);
  }, [url]);

  return tick;
}
