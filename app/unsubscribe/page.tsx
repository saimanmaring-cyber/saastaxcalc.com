import type { Metadata } from "next";
import Link from "next/link";
import SiteShell from "@/components/layout/SiteShell";
import UnsubscribeConfirm from "@/components/marketing/UnsubscribeConfirm";
import { normalizeSubscriberEmail, verifyUnsubscribeToken } from "@/lib/shared/subscribeTokens";

export const metadata: Metadata = {
  title: "Unsubscribe — SaaSTaxCalc.com",
  description: "Stop receiving 2027 deadline updates from SaaSTaxCalc.com.",
  robots: { index: false, follow: false },
  // The address is in the URL: never pass it on to other sites as a referrer
  referrer: "no-referrer",
};

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const email = normalizeSubscriberEmail(firstValue(params.e));
  const token = firstValue(params.t);
  const isValidLink = Boolean(email) && verifyUnsubscribeToken(email, token);

  return (
    <SiteShell>
      <h1 className="hero-title">Unsubscribe</h1>
      <p className="hero-sub">Manage the 2027 deadline updates sent by SaaSTaxCalc.com.</p>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Email updates</h2>
          <span className="panel-meta">One click, effective immediately</span>
        </div>

        <div className="guide-body">
          {isValidLink ? (
            <UnsubscribeConfirm email={email} token={token} />
          ) : (
            <>
              <p style={{ marginTop: 0 }}>
                This unsubscribe link is incomplete or no longer valid. Please use the link at the bottom of
                the most recent email we sent you.
              </p>
              <p>
                You can also email{" "}
                <a href="mailto:support@saastaxcalc.com?subject=unsubscribe">support@saastaxcalc.com</a> with
                the subject “unsubscribe” and we will remove you.
              </p>
            </>
          )}
          <p style={{ fontSize: "13px", marginBottom: 0 }}>
            Account and certificate emails for SaaSTaxCalc workspaces are not affected. See our{" "}
            <Link href="/privacy-policy/">privacy policy</Link>.
          </p>
        </div>
      </div>
    </SiteShell>
  );
}
