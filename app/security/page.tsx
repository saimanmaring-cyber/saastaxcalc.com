import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPageLayout, type PolicyNavItem } from "@/components/layout/PolicyPageLayout";

const PAGE_PATH = "/security/";
const PAGE_TITLE = "Security & Data Retention — SaaSTaxCalc.com";
const PAGE_DESC =
  "An overview of SaaSTaxCalc account safeguards, private certificate storage, access controls, service providers, and data deletion practices.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: { canonical: PAGE_PATH },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    siteName: "SaaSTaxCalc.com",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: [{ url: "/og-image.png", width: 1200, height: 675, alt: PAGE_TITLE }],
  },
  twitter: { card: "summary_large_image", title: PAGE_TITLE, description: PAGE_DESC, images: ["/og-image.png"] },
};

const contents: PolicyNavItem[] = [
  { id: "scope", label: "Scope and shared responsibility" },
  { id: "transport", label: "Connections and account sessions" },
  { id: "access", label: "Roles and workspace access" },
  { id: "documents", label: "Certificate files and signed links" },
  { id: "browser", label: "Browser storage and devices" },
  { id: "providers", label: "Infrastructure and providers" },
  { id: "ai", label: "Optional AI features" },
  { id: "retention", label: "Retention, export, and deletion" },
  { id: "incident", label: "Security concerns and incidents" },
  { id: "assurance", label: "Assurance and limitations" },
  { id: "dpa", label: "Data processing addenda" },
  { id: "contact", label: "Contact" },
];

export default function SecurityPage() {
  return (
    <PolicyPageLayout
      canonicalPath="/security/"
      title="Security & Data Retention"
      description="A plain-language account of the safeguards built into the ECM service, how certificate files are accessed, and what happens when a workspace is closed."
      effectiveDate=""
      lastUpdated="December 14, 2026"
      contents={contents}
    >
      <p className="policy-note">
        This page describes product controls and provider services. It is not a security certification, independent audit report, or promise that a system can never be compromised.
      </p>

      <section id="scope">
        <h2>Scope and shared responsibility</h2>
        <p>
          SaaSTaxCalc operates a public tax-information site and the Exemption Certificate Manager (ECM). The ECM can contain business contact details, state tax identifiers, exemption forms, signatures, and audit activity. We design the service to restrict access to workspace users with permission, but security depends on both our controls and the customer’s choices.
        </p>
        <p>
          SaaSTaxCalc manages the application, cloud configuration, authentication flow, and provider relationships used to deliver ECM. A workspace owner manages its team, chooses who can view or review records, protects account credentials, checks recipient addresses, and decides what information to upload. Customers should not share an owner login, put unrelated sensitive information into notes, or leave former employees in a workspace.
        </p>
        <p>
          Our public calculator is separate from ECM. Calculator amounts are computed in the browser, while the application hosting provider and site analytics tools may receive ordinary page-request and performance information. The calculator does not send the figures entered into its calculator fields through its calculation flow. See the <Link href="/privacy-policy/">Privacy Policy</Link> for details about information and service providers.
        </p>
      </section>

      <section id="transport">
        <h2>Connections and account sessions</h2>
        <p>
          Browser and API traffic uses HTTPS. Sign-in sessions are issued through a server-side authentication flow and carried in signed, HTTP-only cookies with same-site protections. HTTP-only cookies prevent ordinary page scripts from reading the session token. Production cookies are configured for secure transport. Authentication requests are rate-limited to reduce automated guessing and abuse.
        </p>
        <p>
          Password authentication is handled through the configured authentication service. Password reset operations revoke prior sessions so a reset can end access from other devices. Keep a unique password, use a trusted device, and protect access to your email account, since email is used for account verification and security messages.
        </p>
        <p>
          We cannot protect a password reused on another site, an unlocked device, an email inbox controlled by someone else, or a browser extension that can read page content. If a device is shared, sign out when finished and do not choose a setting that keeps the local workspace cache after the session.
        </p>
      </section>

      <section id="access">
        <h2>Roles and workspace access</h2>
        <p>
          ECM uses workspace roles and server-side checks to limit actions such as changing organization settings, sending reminders, deleting customers, exporting audit data, and approving or rejecting certificates. The available roles and permissions depend on the workspace and plan. A hidden button is not the security boundary; server routes check the relevant permission before performing protected actions.
        </p>
        <p>
          Owners should review members and assigned permissions periodically, especially after staffing or client changes. Remove a person’s access when it is no longer needed. CPA and firm users should confirm the active client entity before making changes and should not share a client workspace with another client unless authorized.
        </p>
        <p>
          Some service operations require privileged application credentials to read or write workspace data. Those credentials remain on the server and are not sent to the browser. Customer role controls govern ordinary workspace actions, but they do not mean that a provider or authorized support process can never technically access data when needed to operate or investigate the service.
        </p>
      </section>

      <section id="documents">
        <h2>Certificate files and signed links</h2>
        <p>
          Uploaded certificate files are stored in a private object-storage bucket rather than exposed through a permanent public file address. Application routes check the active organization and use a time-limited signed URL when an authorized workspace user previews or downloads a stored file. The current certificate preview links expire after one hour. Treat any signed link as a temporary bearer link: do not post it publicly or forward it to someone who should not see the file.
        </p>
        <p>
          Upload endpoints validate file type and size before saving supported certificate documents. Temporary customer-list PDFs used for extraction are designed to be removed after processing, and a scheduled cleanup removes temporary imports older than 24 hours. These controls do not guarantee that every upload is free of malicious content or that a file is legally valid. Users should upload only files they are authorized to process and review extracted information against the original.
        </p>
        <p>
          A buyer upload link is a bearer link associated with a customer record. Open requests expire after 90 days without an update. A customer should send a link only to the intended recipient, avoid posting it in public channels, and request a replacement if it has been exposed. A link’s expiration is a workflow control; it does not replace the workspace owner’s responsibility to protect the underlying record.
        </p>
        <p>
          Before sending a request, review the buyer’s email address and the certificate type requested. The recipient should use the link only for the intended submission and should not forward it to another person unless authorized. If the wrong person receives a link, tell the workspace owner promptly so they can assess the record, contact the recipient, and take any available action in the dashboard. Removing a request does not recall a file already downloaded by its recipient.
        </p>
        <h3>Review history is not a separate backup</h3>
        <p>
          ECM records certain workflow events, including certificate approvals and rejections, buyer submissions, and account actions. These events help a customer understand what happened in the workspace. An audit history is not a complete record of every view or download, and it is not an independent backup of the certificate file. Customers that need a complete system-of-record archive should export and store files under their own retention and access policy.
        </p>
      </section>

      <section id="browser">
        <h2>Browser storage and devices</h2>
        <p>
          To keep the dashboard responsive, ECM stores a local or session-only copy of some workspace and profile information in browser storage. The cache can contain company and contact details, customer records, certificate metadata, and interface preferences; inline certificate file data is removed before workspace data is written to the cache. The original certificate object is stored in the private cloud bucket.
        </p>
        <p>
          The account session cookie and browser cache serve different purposes. Signing out clears application profile and workspace cache keys from that browser. Clearing a browser’s site data also removes its cache, but it does not delete cloud records. A browser that is compromised or used by another person may expose information stored locally even if the cloud workspace has role controls.
        </p>
        <p>
          Use a device with current security updates and a screen lock. Avoid public or shared computers for certificate review. If the browser offers a “remember me” or persistent-session option, use it only on a device you control. Customers with a managed-device policy should apply that policy to any browser used to access ECM.
        </p>
      </section>

      <section id="providers">
        <h2>Infrastructure and providers</h2>
        <p>
          ECM depends on specialized cloud providers. Their own security programs and contracts apply to the infrastructure they operate. SaaSTaxCalc does not claim that its own organization has received an independent SOC 2 or ISO security certification. The current application uses:
        </p>
        <div className="policy-table-wrap">
          <table>
            <thead><tr><th>Provider</th><th>Service role</th><th>Examples of information involved</th></tr></thead>
            <tbody>
              <tr><td>Vercel</td><td>Application hosting, web analytics, and performance insights.</td><td>Requests, page activity, device performance, error and delivery details.</td></tr>
              <tr><td>Supabase</td><td>Authentication, PostgreSQL, and private certificate object storage.</td><td>Account, workspace, customer, audit, and certificate information.</td></tr>
              <tr><td>Resend</td><td>Transactional email, reminders, support delivery, and subscriber management.</td><td>Email addresses, message content, delivery state, and unsubscribe status.</td></tr>
              <tr><td>Dodo Payments</td><td>Checkout, subscription billing, invoices, and merchant-of-record services.</td><td>Payment details submitted to Dodo and returned subscription metadata.</td></tr>
              <tr><td>Upstash</td><td>Optional rate limiting and short-lived caching.</td><td>Abuse-prevention counters and temporary cached application data.</td></tr>
              <tr><td>Google and Microsoft Azure AI services</td><td>Optional document extraction and workspace assistant features.</td><td>The file or prompt needed to carry out a user-requested AI action.</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          Data locations, backup retention, and security features can depend on the plan and configuration held with each provider. We do not represent that every copy is stored in one region or that all provider backups are immediately erased when an account is deleted. Ask support about the currently applicable provider configuration if your security review depends on a specific region, certification, or retention period.
        </p>
        <p>
          Provider controls support the service but do not replace SaaSTaxCalc’s application checks or the customer’s access decisions. Each provider has separate documentation covering its own infrastructure and account features. Those materials can change, and a provider’s certification does not automatically certify the SaaSTaxCalc application or organization. Customers conducting procurement reviews should evaluate the relevant provider documentation and our current written agreement together.
        </p>
        <p>
          Dodo Payments handles card entry and transaction processing as merchant of record. SaaSTaxCalc receives subscription and invoice metadata used to link billing to a workspace, but full card numbers do not pass through the application’s workspace database. A transaction receipt or Dodo customer portal may contain payment information under Dodo’s own account and privacy terms.
        </p>
        <p>
          Resend delivers one-time verification codes, invitations, requested checklists, and buyer reminders. An email can contain a link or other information needed to complete that task. Workspace owners should check the recipient list and message content before sending and should use the service only for authorized business communications.
        </p>
      </section>

      <section id="ai">
        <h2>Optional AI features</h2>
        <p>
          A user may ask the application to scan a certificate or customer-list PDF or to answer a message in the workspace assistant. The relevant file content or prompt is then sent to the AI provider configured for that task, which can include Google Gemini or Microsoft Azure AI services. These features are optional; the public calculator does not send its numeric inputs to an AI model.
        </p>
        <p>
          AI results can be wrong, incomplete, or based on an uncertain reading of the document. Review the original file before using any extracted value. Do not submit a file or prompt containing information your organization is not authorized to send to that provider. Provider data handling depends on the service and account configuration; SaaSTaxCalc does not make a universal zero-retention or no-training guarantee for every possible configuration.
        </p>
      </section>

      <section id="retention">
        <h2>Retention, export, and deletion</h2>
        <p>
          Active workspaces retain records to provide the service. ECM does not impose one universal four-, five-, or seven-year legal retention rule because requirements vary by tax authority, transaction, and customer policy. The workspace owner should decide how long to keep each category of record and export it where its own retention program requires an independent copy.
        </p>
        <p>
          Workspace users with the required permission can export records available to them through dashboard reports and audit tools. Export availability can depend on account status, subscription, role, file availability, and service operation. A user should not assume that an export feature replaces a company backup policy or a government filing record.
        </p>
        <p>
          To request deletion, the workspace owner should email <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> from an account address and identify the workspace. We verify authority before acting. Once a request is approved, we remove the requested workspace records and certificate files from active primary systems where technically available, subject to records we must keep for law, security, billing, dispute, or fraud-prevention purposes.
        </p>
        <p>
          Provider backup copies may remain until the applicable backup or disaster-recovery lifecycle expires or overwrites them. SaaSTaxCalc does not currently publish a single number of days that covers every provider and every backup configuration. A local browser cache is separate and should be cleared by signing out or clearing site data. Copies previously exported, downloaded, emailed, or stored by a workspace customer or recipient are outside our control.
        </p>
        <p>
          Export before submitting a deletion request if your organization needs a retained copy. A deletion request should identify the workspace and the records to remove, and should come from an owner or another person with documented authority. We may ask for confirmation when a request could affect another client, an active billing record, or information subject to a legal hold. We will not ask for a password by email.
        </p>
        <p>
          A subscription cancellation does not itself delete a workspace. A deletion request does not itself cancel a subscription. Owners should submit both requests if they want to stop billing and remove active workspace data.
        </p>
      </section>

      <section id="incident">
        <h2>Security concerns and incidents</h2>
        <p>
          If you think an account, certificate file, buyer link, or service endpoint has been exposed, contact <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> promptly. Include the workspace name, a short description, when you noticed the issue, and a safe way for us to follow up. Do not email passwords, full tax IDs, or an exposed certificate unless support specifically asks for a secure transfer method.
        </p>
        <p>
          We review reports, take reasonable steps to contain confirmed issues, and provide notice to affected customers or authorities when required by law or contract. A report does not guarantee a particular investigation timeline or remedy. If a buyer link was shared with the wrong person, the workspace owner should also contact the buyer and remove or replace the link where the product permits.
        </p>
        <p>
          If the issue involves an active account, change its password from a trusted device and review workspace members and recent activity while we investigate. If you suspect an email account has been compromised, secure that account too because it may be used for verification or password recovery. Do not publish an active signed file URL or buyer link in a ticket or public issue; describe the affected record without exposing the document itself.
        </p>
        <p>
          We may ask for enough information to reproduce a technical problem, such as the affected page, approximate time, browser, and error message. Do not attach a full certificate or tax ID to a general report unless we provide a secure way to send it. If you send a vulnerability report, give us time to investigate and coordinate a fix before sharing details publicly.
        </p>
      </section>

      <section id="assurance">
        <h2>Assurance and limitations</h2>
        <p>
          Security is an ongoing effort, not a feature that can be guaranteed by a page of claims. SaaSTaxCalc relies on cloud providers for hosting, database, storage, email, analytics, and payment infrastructure and applies application-level access controls. We have not represented that SaaSTaxCalc itself has completed an independent SOC 2 audit, penetration test certification, or ISO certification. Ask us for current evidence before treating the service as meeting a specific procurement requirement.
        </p>
        <p>
          No internet service can guarantee that transmission, storage, or a user endpoint will never be compromised. To the extent allowed by law, this page describes our current safeguards and does not create a warranty of zero risk. The <Link href="/terms/">Terms of Service</Link> and <Link href="/privacy-policy/">Privacy Policy</Link> govern use of the service and handling of information.
        </p>
      </section>

      <section id="dpa">
        <h2>Data processing addenda</h2>
        <p>
          Some business customers need a written data processing addendum (“DPA”) for personal information handled in their ECM workspace. SaaSTaxCalc can discuss a DPA request at <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>. A request is not itself a signed DPA; the addendum applies only when the parties have agreed to its terms. Customers should not assume that sending a request changes their existing agreement or creates a certification.
        </p>
        <p>
          A customer that acts as controller for buyer information remains responsible for its instructions, lawful basis, transparency notices, data-subject responses, and retention decisions. SaaSTaxCalc will process workspace information to provide the contracted service and follow documented customer instructions, subject to applicable law and any signed DPA.
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <p>
          For a security questionnaire, vulnerability report, retention question, or DPA request, email SaaSTaxCalc at <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> or use the <Link href="/contact/">Contact page</Link>. Please include enough context to route your request, but do not send credentials or unnecessary customer tax records.
        </p>
        <p className="policy-endnote">
          Read our <Link href="/privacy-policy/">Privacy Policy</Link>, <Link href="/terms/">Terms of Service</Link>, <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link>, and <Link href="/disclaimer/">Tax Disclaimer</Link>.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
