import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Upload Tax Exemption Certificate — SaaSTaxCalc.com",
  robots: { index: false, follow: false },
};

export default function UploadLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
