import type { Metadata } from "next";
import AuditorShareRoomClient from "@/components/ecm/AuditorShareRoomClient";

export const metadata: Metadata = {
  title: "Read-Only Compliance Audit Room — SaaSTaxCalc",
  description: "Private read-only sales tax exemption certificate audit room.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AuditorShareRoomAliasPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <AuditorShareRoomClient token={token} />;
}
