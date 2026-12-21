import type { Metadata } from "next";
import React from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ECM_SESSION_COOKIE, verifySessionToken } from "@/lib/ecm/ecmServerAuth";
import { resolveMemberOrgContext } from "@/lib/ecm/ecmServerOrg";
import { buildLoginNextParam, ECM_RETURN_PATH_HEADER } from "@/lib/shared/safeRedirect";

export const metadata: Metadata = {
  title: "Dashboard — Exemption Certificate Manager",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const hdrs = await headers();
  const host = (hdrs.get("x-forwarded-host") || hdrs.get("host") || "").trim();
  const hostName = host.split(":")[0].toLowerCase();
  const isLocalHost =
    hostName === "localhost" || hostName === "127.0.0.1" || hostName.endsWith(".localhost");

  if (
    process.env.NODE_ENV !== "production" &&
    isLocalHost &&
    cookieStore.get("st_ecm_local_demo")?.value === "1"
  ) {
    return <>{children}</>;
  }

  const rawToken = cookieStore.get(ECM_SESSION_COOKIE)?.value;
  let decodedToken: string | null = null;
  if (rawToken) {
    try {
      decodedToken = decodeURIComponent(rawToken);
    } catch {
      decodedToken = null;
    }
  }
  const session = verifySessionToken(decodedToken);
  const ctx = session?.email
    ? await resolveMemberOrgContext(session.email, { sessionIat: session.iat })
    : null;
  if (!session?.email || !ctx) {
    const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(host);
    // Preserve the deep link (e.g. ?view=customers from an email) across the login round-trip.
    // The path is set by proxy.ts and is still validated against the in-app allowlist here.
    const loginPath = isAppHost ? "/login/" : "/exemptions/login/";
    const returnPath = (hdrs.get(ECM_RETURN_PATH_HEADER) || "").trim();
    // The bare dashboard URL is already the default post-login destination: keep the login URL clean.
    const isDefaultDestination = /^\/(?:exemptions\/)?dashboard\/?$/.test(returnPath);
    const nextParam = isDefaultDestination ? "" : buildLoginNextParam(returnPath);
    redirect(nextParam ? `${loginPath}?${nextParam}` : loginPath);
  }
  return <>{children}</>;
}
