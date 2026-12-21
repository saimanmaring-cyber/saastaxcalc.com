import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isLocalAdminHost } from "@/lib/admin/founderLocalGuard";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Founder Admin — SaaSTaxCalc (Local Only)",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function LocalFounderAdminPage() {
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");

  // Hard security block: never accessible on live/production domains
  if (!isLocalAdminHost(host)) {
    notFound();
  }

  return <AdminDashboardClient />;
}
