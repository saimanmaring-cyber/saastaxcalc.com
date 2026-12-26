import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPageLayout, type PolicyNavItem } from "@/components/layout/PolicyPageLayout";

const PAGE_PATH = "/security/";
const PAGE_TITLE = "Security, Encryption & Data Retention — SaaSTaxCalc.com";
const PAGE_DESC =
  "How SaaSTaxCalc protects buyer EINs and resale certificates: AES-256 encryption at rest, TLS 1.3 in transit, database row-level tenant isolation, 1-hour expiring links, tamper-resistant audit logs, and data deletion workflows.";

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
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: ["/og-image.png"],
  },
};

const contents: PolicyNavItem[] = [
  { id: "encryption", label: "Encryption and transport security" },
  { id: "isolation", label: "Tenant isolation and access controls" },
  { id: "documents", label: "Certificate storage and audit logs" },
  { id: "retention", label: "Data export and deletion workflows" },
  { id: "providers", label: "Infrastructure and SOC 2 status" },
  { id: "browser", label: "Browser storage and devices" },
  { id: "ai", label: "Optional AI features" },
  { id: "scope", label: "Shared responsibility" },
  { id: "incident", label: "Security concerns and incidents" },
  { id: "dpa", label: "Security reviews and DPAs" },
  { id: "contact", label: "Contact" },
];

export default function SecurityPage() {
  return (
    <PolicyPageLayout
      canonicalPath="/security/"
      title="Security & Data Retention"
      description="How SaaSTaxCalc protects buyer tax IDs and resale certificates, isolates each company workspace, and handles data exports and deletion."
      effectiveDate=""
      lastUpdated="December 26, 2026"
      contents={contents}
    >
      <div className="policy-summary-grid" aria-label="Security controls at a glance">
        <div className="policy-summary-card">
          <span className="policy-summary-kicker">Encryption</span>
          <h3>AES-256 at rest &amp; TLS 1.3 in transit</h3>
          <p>
            Database records and certificate files are encrypted at rest with AES-256 on Supabase
            infrastructure. All web and API connections enforce HTTPS (TLS 1.3) with HSTS.
          </p>
        </div>
        <div className="policy-summary-card">
          <span className="policy-summary-kicker">Tenant Isolation</span>
          <h3>Database row-level isolation</h3>
          <p>
            Row-Level Security is enabled on every workspace table with zero direct browser access.
            Every read and write is checked on the server against your active organization and role.
          </p>
        </div>
        <div className="policy-summary-card">
          <span className="policy-summary-kicker">Private Files</span>
          <h3>1-hour expiring signed links</h3>
          <p>
            Resale certificates sit in a private storage bucket with no permanent public URLs.
            Authorized previews and downloads use short-lived signed links that expire after 1 hour.
          </p>
        </div>
        <div className="policy-summary-card">
          <span className="policy-summary-kicker">Audit &amp; Deletion</span>
          <h3>Tamper-resistant logs &amp; self-serve deletion</h3>
          <p>
            Workspace activity is recorded in an append-only SHA-256 hash-chained audit log. Export
            your Audit ZIP and permanently delete your workspace directly from Settings anytime.
          </p>
        </div>
      </div>

      <p className="policy-note">
        Evaluating SaaSTaxCalc before uploading real buyer EINs or resale certificates? You can test
        the full workflow with sample records in our{" "}
        <Link href="/try/">Live Interactive Sandbox</Link> without creating an account or uploading
        customer files.
      </p>

      <section id="encryption">
        <h2>Encryption and transport security</h2>
        <p>
          All browser, dashboard, buyer upload link, and API traffic is encrypted in transit over
          HTTPS using TLS 1.3. We enforce HTTP Strict Transport Security (HSTS with preload), a
          Content Security Policy (CSP), clickjacking protection, MIME-sniffing protection, and
          no-store cache headers on private workspace endpoints so sensitive tax records are not
          cached by shared proxies.
        </p>
        <p>
          Customer records, buyer tax identifiers (EINs and state resale numbers), audit logs, and
          uploaded certificate files are encrypted at rest using AES-256 inside our Supabase
          PostgreSQL database and private object storage.
        </p>
        <p>
          Sign-in sessions are issued through a server-side authentication flow and carried in
          signed, HTTP-only cookies with same-site protections. Ordinary page scripts cannot read
          the session token. Authentication and verification endpoints are rate-limited to block
          automated password guessing, and resetting a password revokes prior active sessions across
          other devices. Incoming billing and email webhooks verify cryptographic signatures using
          constant-time comparison before processing events.
        </p>
      </section>

      <section id="isolation">
        <h2>Tenant isolation and access controls</h2>
        <p>
          Every tenant table in PostgreSQL (organizations, team members, customers, certificates,
          email logs, audit events, billing records, and integrations) has Row-Level Security (RLS)
          enabled with zero direct policies granted to public or browser roles. As a second layer of
          defense, direct table grants are revoked from browser-facing database roles. A visitor’s
          browser cannot query the database or file storage directly.
        </p>
        <p>
          All workspace reads and writes pass through authenticated server routes. Before returning
          or changing data, the server verifies the caller’s signed session, confirms membership in
          the active organization, scopes every query to that organization ID, and enforces role
          permissions. Available roles separate Finance Admins, Tax Reviewers, Sales/AR team
          members, and read-only external CPAs or auditors. A hidden button in the interface is
          never the security boundary—protected actions are checked on the server.
        </p>
        <p>
          Server-only service credentials remain on the backend and are never exposed to the
          browser. Owners should review workspace members periodically and remove former employees
          or external advisors promptly. CPA and firm users should confirm the active client entity
          before making changes.
        </p>
      </section>

      <section id="documents">
        <h2>Certificate storage and audit logs</h2>
        <p>
          Uploaded resale certificates and exemption forms are stored in a private cloud object
          storage bucket rather than exposed at a permanent public URL. When an authorized team
          member previews or downloads a file, the server confirms organization access and issues a
          time-limited signed URL that expires after one hour. Treat signed links as temporary
          bearer links: do not post them publicly or forward them to anyone outside your review
          process.
        </p>
        <p>
          Upload endpoints check file type and size before saving certificate documents. Temporary
          customer-list PDFs uploaded for extraction are deleted after processing, and a scheduled
          cleanup job removes any leftover temporary imports older than 24 hours.
        </p>
        <p>
          Buyer upload links are scoped to a specific customer request so buyers can submit and
          eSign without creating a password. Open links expire after 90 days without an update.
          Check the buyer’s email address before sending a request, and replace or remove the
          request if a link was sent to the wrong person. Removing a request stops future uploads
          through that link, though it cannot recall a file someone already downloaded.
        </p>
        <h3>Tamper-resistant audit trail</h3>
        <p>
          Key workspace actions—including buyer submissions, approvals, rejections, deletions, and
          account changes—are logged in an append-only audit table. Each new audit row is linked to
          the previous row for that organization with a SHA-256 hash chain, and database triggers
          block updates and deletions to audit entries while the organization remains active.
        </p>
        <p>
          An audit history helps your team document review steps during a state sales tax audit, but
          it is not a separate backup of the underlying PDF files. Organizations with formal
          archival requirements should periodically export their state-sorted Audit ZIP and store a
          copy under their own retention policy.
        </p>
      </section>

      <section id="retention">
        <h2>Data export and deletion workflows</h2>
        <p>
          Active workspaces keep records for as long as you need them. Because sales tax audit
          lookback windows vary by state (often 3 to 7 years), SaaSTaxCalc does not auto-purge your
          active exemption records. Authorized users can export customer tables, audit logs, and
          state-sorted certificate ZIP archives from the dashboard at any time.
        </p>
        <div className="policy-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Deletion scope</th>
                <th>How it works</th>
                <th>What is removed</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Single customer &amp; certificates</td>
                <td>Delete directly inside the ECM dashboard (requires workspace permission).</td>
                <td>
                  Removes the customer record from PostgreSQL and immediately deletes all attached
                  certificate files from private storage.
                </td>
              </tr>
              <tr>
                <td>Temporary customer-list imports</td>
                <td>Automatic cleanup after extraction, plus a 24-hour scheduled sweep.</td>
                <td>Temporary PDFs uploaded for bulk extraction are permanently purged.</td>
              </tr>
              <tr>
                <td>Full workspace &amp; account closure</td>
                <td>
                  Workspace owners can download a full Audit ZIP and permanently delete their
                  workspace directly in <strong>Settings &rarr; Organization</strong> (after
                  cancelling any active paid subscription), or email{" "}
                  <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> for
                  assistance.
                </td>
                <td>
                  Immediately erases the organization, customer records, buyer tax IDs, team seats,
                  audit history, and all stored certificate files from primary systems, and signs
                  out the session. A non-PII deletion record (org ID, counts, timestamp) is logged
                  for compliance verification, subject to billing or legal records we are required
                  to retain.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Provider disaster-recovery backups expire on each infrastructure provider’s standard
          rotation schedule rather than instantaneously. Cancelling a paid subscription keeps your
          existing records safely stored until you choose to delete them, and self-serve workspace
          deletion checks for active auto-renewing subscriptions first so you are never billed
          after closing your workspace.
        </p>
      </section>

      <section id="providers">
        <h2>Infrastructure and SOC 2 status</h2>
        <p>
          We want to be completely transparent during vendor security reviews:{" "}
          <strong>
            SaaSTaxCalc as a company has not yet completed an independent SOC 2 Type II or ISO
            27001 audit.
          </strong>{" "}
          We run our application on specialized cloud providers that maintain independent SOC 2
          Type II attestations for their underlying infrastructure, and we plan to pursue our own
          independent SOC 2 attestation as customer volume grows.
        </p>
        <div className="policy-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Service role</th>
                <th>Data handled</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Vercel</td>
                <td>Application hosting, edge TLS, web analytics, and performance monitoring.</td>
                <td>Web requests, routing, error diagnostics, and page performance metrics.</td>
              </tr>
              <tr>
                <td>Supabase</td>
                <td>Authentication, AES-256 encrypted PostgreSQL, and private certificate storage.</td>
                <td>Workspace, user, customer, audit log, and uploaded certificate files.</td>
              </tr>
              <tr>
                <td>Resend</td>
                <td>Transactional email delivery (verification codes, buyer links, reminders).</td>
                <td>Recipient email addresses, message bodies, and delivery status.</td>
              </tr>
              <tr>
                <td>Dodo Payments</td>
                <td>Checkout, subscription billing, invoices, and merchant-of-record handling.</td>
                <td>Payment card details (never stored in SaaSTaxCalc) and subscription metadata.</td>
              </tr>
              <tr>
                <td>Upstash</td>
                <td>Rate limiting and short-lived abuse-prevention counters.</td>
                <td>Temporary request counters and short-lived operational cache entries.</td>
              </tr>
              <tr>
                <td>Google &amp; Microsoft Azure AI</td>
                <td>Optional certificate field extraction and workspace assistant features.</td>
                <td>Only the specific file or prompt submitted when a user triggers an AI action.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          A cloud provider’s certification covers its infrastructure and does not certify the
          SaaSTaxCalc organization itself. Dodo Payments handles all card entry as merchant of
          record; full card numbers never pass through our database.
        </p>
      </section>

      <section id="browser">
        <h2>Browser storage and devices</h2>
        <p>
          To keep the dashboard fast, ECM stores a local or session copy of basic workspace metadata
          and interface preferences in browser storage. Raw certificate files are never cached in
          browser storage—they remain in the private cloud bucket.
        </p>
        <p>
          Signing out clears workspace cache keys from that browser. Clearing browser site data also
          removes the local cache without affecting your cloud records. Use a locked, up-to-date
          device when reviewing customer tax documents and avoid shared or public computers.
        </p>
      </section>

      <section id="ai">
        <h2>Optional AI features</h2>
        <p>
          When you choose to scan a certificate PDF, extract a customer list, or ask a question in
          the workspace assistant, the selected file or prompt is sent to Google Gemini or Microsoft
          Azure AI services to carry out that request. These tools are optional—the public sales tax
          calculators run in your browser and never send calculator figures to an AI model.
        </p>
        <p>
          Always verify AI-extracted tax IDs, dates, and entity names against the original uploaded
          certificate before approving an exemption. Do not submit files your organization is not
          authorized to process with those providers.
        </p>
      </section>

      <section id="scope">
        <h2>Shared responsibility</h2>
        <p>
          SaaSTaxCalc manages application security, cloud configuration, authentication flows,
          database isolation, and sub-processor relationships. Each workspace owner manages team
          membership, chooses who can approve or export records, protects account passwords and
          email access, and verifies recipient addresses before sending buyer links.
        </p>
        <p>
          Our public sales tax calculators are separate from ECM and compute figures directly in
          your browser. See our <Link href="/privacy-policy/">Privacy Policy</Link> for details on
          site analytics and cookies.
        </p>
      </section>

      <section id="incident">
        <h2>Security concerns and incidents</h2>
        <p>
          If you discover a vulnerability or suspect an account, certificate file, or buyer link has
          been exposed, email{" "}
          <a href="mailto:security@saastaxcalc.com">security@saastaxcalc.com</a> (for vulnerability
          reports) or <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> (for
          workspace incidents) right away. Include the workspace name, a brief summary, and when you
          noticed the issue. Do not email passwords, full tax IDs, or active signed file URLs.
        </p>
        <p>
          We review reports promptly, take steps to contain confirmed issues, and notify affected
          customers or authorities when required by law or contract. If an account may be
          compromised, reset its password immediately from a trusted device—which revokes other
          active sessions—and review your team list and recent audit log entries.
        </p>
      </section>

      <section id="dpa">
        <h2>Security reviews and DPAs</h2>
        <p>
          Need a completed vendor security questionnaire or a written Data Processing Addendum
          (DPA) for your procurement team? Email{" "}
          <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> with your company
          name and requirements. A DPA applies once both parties have signed it.
        </p>
        <p>
          No internet service can guarantee zero risk. To the extent allowed by law, this page
          describes our active safeguards and does not create a separate warranty beyond our{" "}
          <Link href="/terms/">Terms of Service</Link> and{" "}
          <Link href="/privacy-policy/">Privacy Policy</Link>.
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <p>
          For security questionnaires, DPA requests, or workspace deletion requests, email{" "}
          <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> or use our{" "}
          <Link href="/contact/">Contact page</Link>. For responsible vulnerability disclosure,
          email <a href="mailto:security@saastaxcalc.com">security@saastaxcalc.com</a>.
        </p>
        <p className="policy-endnote">
          Related policies: <Link href="/privacy-policy/">Privacy Policy</Link>,{" "}
          <Link href="/terms/">Terms of Service</Link>,{" "}
          <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link>, and{" "}
          <Link href="/disclaimer/">Tax Disclaimer</Link>.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
