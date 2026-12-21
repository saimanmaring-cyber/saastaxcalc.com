import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Sign Up — Exemption Certificate Manager",
  robots: { index: false, follow: false },
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
