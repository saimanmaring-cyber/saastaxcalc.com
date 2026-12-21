import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Account Settings — Exemption Certificate Manager",
  robots: { index: false, follow: false },
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
