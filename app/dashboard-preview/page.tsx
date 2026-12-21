import type { Metadata } from "next";
import { EcmDashboardRedesignPreview } from "@/components/EcmDashboardRedesignPreview";

export const metadata: Metadata = {
  title: "Dashboard Redesign Preview — SaaSTaxCalc",
  robots: { index: false, follow: false },
};

export default function DashboardPreviewPage() {
  return <EcmDashboardRedesignPreview />;
}
