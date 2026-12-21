import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { isValidSupportDeskGate } from "@/lib/admin/supportDeskGate";
import { HiddenSupportDeskClient } from "@/components/admin/HiddenSupportDeskClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Founder Desk — SaaSTaxCalc",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Founder Desk",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3f5ec",
  width: "device-width",
  initialScale: 1,
};

export default async function HiddenSupportDeskPage({
  params,
}: {
  params: Promise<{ gate: string }>;
}) {
  const { gate } = await params;

  // Hard security block: any unknown path returns a standard 404 Page Not Found
  if (!isValidSupportDeskGate(gate)) {
    notFound();
  }

  return <HiddenSupportDeskClient gate={gate} />;
}
