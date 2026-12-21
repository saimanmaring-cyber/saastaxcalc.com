"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function EcmProfileRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
    const baseDashboard = isAppHost ? "/dashboard/" : "/exemptions/dashboard/";
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.replace(/^#/, "").toLowerCase();
    const next = new URLSearchParams();
    next.set("view", "settings");

    if (hash === "billing" || params.get("checkout")) {
      next.set("tab", "billing");
    } else if (hash === "team") {
      next.set("tab", "team");
    } else if (hash === "branding") {
      next.set("tab", "branding");
    } else if (hash === "contact") {
      next.set("tab", "contact");
    } else if (hash === "entities" || hash === "overview") {
      next.set("tab", "overview");
    } else {
      next.set("tab", "general");
    }

    if (params.get("checkout")) next.set("checkout", params.get("checkout")!);
    if (params.get("plan")) next.set("plan", params.get("plan")!);
    if (params.get("status")) next.set("status", params.get("status")!);

    const hashSuffix = hash === "entities" ? "#entities" : "";
    router.replace(`${baseDashboard}?${next.toString()}${hashSuffix}`);
  }, [router]);

  return null;
}
