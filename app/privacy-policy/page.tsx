import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPageLayout, type PolicyNavItem } from "@/components/layout/PolicyPageLayout";

export const metadata: Metadata = {
  title: "Privacy Policy — SaaSTaxCalc.com",
  description:
    "How SaaSTaxCalc handles information across its public calculators, Exemption Certificate Manager, support, email, analytics, and optional AI features.",
  alternates: { canonical: "/privacy-policy/" },
};

const contents: PolicyNavItem[] = [
  { id: "who-we-are", label: "Who we are and what this covers" },
  { id: "roles", label: "Our role and your role" },
  { id: "information", label: "Information we handle" },
  { id: "uses", label: "How we use information" },
  { id: "calculators", label: "Public calculators and analytics" },
  { id: "vendors", label: "Service providers" },
  { id: "storage", label: "Browser storage and cookies" },
  { id: "sharing", label: "When information is shared" },
  { id: "retention", label: "Retention and deletion" },
  { id: "rights", label: "Privacy choices and rights" },
  { id: "transfers", label: "International processing" },
  { id: "security", label: "Security and incidents" },
  { id: "children", label: "Children and age limits" },
  { id: "changes", label: "Changes and contact" },
];

export default function PrivacyPolicyPage() {
  return (
    <PolicyPageLayout
      canonicalPath="/privacy-policy/"
      title="Privacy Policy"
      description="A practical explanation of the information SaaSTaxCalc handles, where it goes, and the choices available to you when you use our calculators, forms, and certificate workspace."
      effectiveDate="December 14, 2026"
      lastUpdated="December 14, 2026"
      contents={contents}
    >
      <p className="policy-note">
        This notice covers the public website and SaaSTaxCalc’s Exemption Certificate Manager (ECM). If your company uses ECM to store information about its buyers, your company decides why that information is collected. SaaSTaxCalc processes it to provide the workspace and its requested features.
      </p>

      <section id="who-we-are">
        <h2>Who we are and what this covers</h2>
        <p>
          SaaSTaxCalc (“SaaSTaxCalc,” “we,” “us,” or “our”) operates saastaxcalc.com and the SaaSTaxCalc Exemption Certificate Manager. This Privacy Policy describes our information practices when you browse our public pages, use a tax calculator or readiness form, create or join an ECM workspace, submit a buyer certificate, contact support, subscribe to email updates, or use an optional AI-assisted feature. It applies to information we collect directly and information our service providers handle for us to run those activities.
        </p>
        <p>
          ECM and the public calculator site serve different purposes. Calculator figures are calculated in your browser. ECM is an account-based service: workspace data is sent to our application and database so team members can retrieve it from their devices. The privacy practices for one service should not be assumed to describe the other.
        </p>
        <p>
          This notice is not a substitute for a written data processing agreement between SaaSTaxCalc and an ECM customer. We expect the business using ECM to have the rights and notices needed to provide buyer and employee information to the service. We can provide a data processing addendum on request at <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>; contact us before uploading regulated or especially sensitive information if your contract requires one.
        </p>
      </section>

      <section id="roles">
        <h2>Our role and your role</h2>
        <p>
          We decide how to use website visitor, account owner, team member, support, and mailing-list information. For buyer records uploaded by an ECM customer, the customer generally decides why the information is used; we process it to provide the workspace and follow that customer’s instructions.
        </p>
        <p>
          When an ECM customer uploads buyer contacts, state tax identifiers, exemption certificates, signatures, or review notes, the customer generally determines the business purpose for using that information. The customer is responsible for selecting a lawful reason to collect it, giving any notices required to buyers and employees, deciding how long to keep the tax records, and responding to requests about records under its control. SaaSTaxCalc processes workspace content to provide the customer’s instructions, such as storing a certificate, showing it to an authorized reviewer, generating an export, or sending a reminder selected by the customer.
        </p>
      </section>

      <section id="information">
        <h2>Information we handle</h2>
        <h3>Account and workspace information</h3>
        <p>
          When a person registers, accepts an invitation, or uses ECM, we handle information such as name, work email, company or firm name, password credentials managed through our authentication service, account and team role, selected plan, billing status, and security events. Team owners can add names, emails, roles, state assignments, and reminder preferences for colleagues. We also process an organization’s profile, workspace settings, and subscription identifiers needed to connect the account to billing.
        </p>
        <h3>Customer records and certificates</h3>
        <p>
          Depending on how the ECM customer uses the service, its workspace may contain buyer business names, contact names and addresses, state tax or permit identifiers, exemption reasons, customer numbers, states covered, certificate files, typed or drawn signatures, signer details, signed and expiration dates, reviewer notes, email addresses, reminders, and audit events. A certificate may contain additional information entered by its signer. We do not require customers to place unrelated personal information in these fields.
        </p>
        <h3>Website, support, and email information</h3>
        <p>
          We receive the information someone enters into the contact form, such as name, email, company, topic, and message. A readiness assessment can include name, company, email, chosen answers about sales-tax exposure and certificate practices, and whether the person separately opted in to deadline emails. If someone asks for a checklist or joins a waitlist, we handle the email address and the source or subscription status needed to send the requested material and honor an unsubscribe.
        </p>
        <h3>Billing information</h3>
        <p>
          Dodo Payments processes checkout, subscription payments, invoices, and applicable transaction taxes as merchant of record. We receive account-level billing metadata such as a plan, billing interval, subscription or customer identifier, payment state, invoice references, and renewal timing. Payment card details are entered with Dodo Payments; SaaSTaxCalc does not receive or store full card numbers through the application.
        </p>
      </section>

      <section id="uses">
        <h2>How we use information</h2>
        <p>We use information for the following purposes:</p>
        <ul>
          <li>Create and secure accounts, authenticate users, apply team permissions, and manage access.</li>
          <li>Store, display, review, search, and export workspace records as an ECM customer directs.</li>
          <li>Send requested service emails, process billing, answer support requests, and prevent abuse.</li>
          <li>Deliver requested reports and checklists, and send optional updates only where separately selected.</li>
          <li>Measure site traffic and performance, comply with law, and protect legal rights.</li>
        </ul>
      </section>

      <section id="calculators">
        <h2>Public calculators and analytics</h2>
        <p>
          The public calculator’s tax amounts and results are calculated in the browser. The values typed into the calculator, selected jurisdictions, and generated PDF content are not sent to our application by the calculator logic. The page itself still loads from our hosting provider, and general request and performance data may be handled by the hosting and measurement services described below. Avoid entering confidential customer or payment details into a public calculator; it does not need them.
        </p>
        <p>
          The site includes Vercel Web Analytics and Speed Insights, which measure page activity and browser performance. A separate analytics frame receives limited signup and readiness event names with a sanitized public route, not calculator inputs or passwords. Providers may process technical request data to provide those measurements.
        </p>
        <p>
          Analytics is separate from the ECM session cookie and does not build a profile of calculator figures. See Vercel’s <a href="https://vercel.com/docs/analytics/privacy-policy" target="_blank" rel="noopener noreferrer">Web Analytics privacy information</a> and <a href="https://vercel.com/docs/speed-insights/metrics" target="_blank" rel="noopener noreferrer">Speed Insights metric description</a> for provider details.
        </p>
      </section>

      <section id="vendors">
        <h2>Service providers</h2>
        <p>
          We use these providers to host the application and deliver requested features, under the terms and settings of our accounts:
        </p>
        <div className="policy-table-wrap">
          <table>
            <thead><tr><th>Provider</th><th>Why the service is used</th><th>Information that may be involved</th></tr></thead>
            <tbody>
              <tr><td>Vercel</td><td>Application hosting, delivery, analytics, and performance measurement.</td><td>Request and device data, page and performance events, and application traffic.</td></tr>
              <tr><td>Supabase</td><td>Authentication, database, and private object storage for ECM files.</td><td>Account credentials, workspace records, certificate files, and application data.</td></tr>
              <tr><td>Resend</td><td>Verification, invitation, reminder, support, report, and requested checklist email delivery; mailing-list management.</td><td>Recipient and sender addresses, message content, delivery status, and subscriber status.</td></tr>
              <tr><td>Dodo Payments</td><td>Merchant-of-record checkout, billing, tax handling, subscription status, and invoices.</td><td>Checkout and billing details that the provider collects, plus subscription metadata returned to us.</td></tr>
              <tr><td>Upstash</td><td>Optional rate limiting and short-lived application caching.</td><td>Temporary counters and cached workspace data needed to protect or speed up a request.</td></tr>
              <tr><td>Google Gemini and Azure AI services</td><td>Optional certificate/customer-list extraction or workspace assistant features when a user invokes them.</td><td>The selected document or prompt and the information needed to produce the requested extraction or reply.</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          AI features are optional. A scan or assistant request sends the relevant file or prompt to the configured AI provider. Submit information only with the workspace owner’s authority. Provider retention and model-use terms depend on the service and account; we do not promise zero retention or no model improvement for every configuration. Ask us about the current configuration if a specific requirement applies.
        </p>
        <p>
          We do not control a provider’s independent handling of information under its own legal obligations. Provider names and purposes can change as the application changes. We will update this notice when a material change affects the information practices described here.
        </p>
      </section>

      <section id="storage">
        <h2>Browser storage and cookies</h2>
        <p>
          ECM uses an HTTP-only session cookie to keep a signed-in browser connected to its account. The browser cannot read the cookie through ordinary page scripts. Users can choose whether a local workspace cache persists in local storage or lasts only for the browser session. The cache can include workspace profiles, customer and certificate metadata, dashboard preferences, and other information used to make the workspace load smoothly. Inline file data is stripped before the workspace cache is written; certificate files themselves are kept in the private cloud storage service.
        </p>
        <p>
          Clearing browser storage removes that local cache without deleting the cloud workspace. Logging out clears the application cache. On shared devices, sign out and avoid persistent sign-in. Browser storage can be read by scripts running on the same site, so protect the device and avoid untrusted extensions.
        </p>
        <p>
          Vercel describes its analytics tools as cookie-free. Blocking cookies or local storage can prevent sign-in or affect workspace features. We do not use cookies to sell advertising profiles.
        </p>
      </section>

      <section id="sharing">
        <h2>When information is shared</h2>
        <p>
          We do not sell personal information or share it for cross-context behavioral advertising. We disclose information only where needed to run the service or respond to a valid request, including:
        </p>
        <ul>
          <li><strong>Service providers:</strong> the providers listed above process information to host, secure, email, analyze, bill, or support requested features.</li>
          <li><strong>Workspace members:</strong> people with permission in the ECM customer’s organization can view or act on the workspace records their role permits. The customer controls invitations and access.</li>
          <li><strong>Buyer and vendor email recipients:</strong> a reminder or upload request selected by a workspace can send the related message and link to the buyer contact entered by that workspace.</li>
          <li><strong>Legal and safety requests:</strong> we may disclose information when required by law or reasonably needed to respond to legal process, protect a person, investigate abuse, or enforce an agreement.</li>
          <li><strong>Business changes:</strong> information may transfer as part of a merger, acquisition, financing, restructuring, or sale of assets, subject to appropriate protections and notice where required.</li>
        </ul>
      </section>

      <section id="retention">
        <h2>Retention and deletion</h2>
        <p>
          We keep account and workspace information while the account is active and while it is needed to provide the service, maintain security, resolve disputes, and meet legal obligations. ECM customers choose how long to retain their buyer records for tax administration and audit needs. SaaSTaxCalc does not set a universal legal retention period for a customer’s exemption certificates; audit periods differ by jurisdiction and circumstance. A customer should follow its own records policy rather than treat a sample number on the site as a legal requirement.
        </p>
        <p>
          An owner can ask to delete a workspace or its data by contacting <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>. We verify authority before acting. When a verified request is completed, we remove the requested records and associated certificate objects from active primary systems where technically available, subject to legal holds, transaction records we must retain, and data the customer is required to preserve. Some residual copies may remain in provider backups or disaster-recovery systems for the provider’s normal backup lifecycle; they are not restored to ordinary service use and expire or are overwritten through that lifecycle. We do not currently publish a fixed number of days for every provider’s backup copies, so we will not promise immediate deletion from every backup.
        </p>
        <p>
          Browser caches are separate from cloud data. Signing out does not remove copies already exported or downloaded.
        </p>
      </section>

      <section id="rights">
        <h2>Privacy choices and rights</h2>
        <p>
          Depending on where you live and how the information is used, privacy laws may give you rights to request access to or a copy of personal information, correction, deletion, portability, restriction or objection to certain processing, or withdrawal of consent. California residents may have rights to know, delete, correct, opt out of sale or sharing, limit certain uses of sensitive personal information, and receive equal service when exercising a privacy right. We do not sell personal information or share it for cross-context behavioral advertising. Rights have exceptions, and some requests must be directed to the business that controls the records.
        </p>
        <p>
          If your information is in an ECM customer’s workspace, contact that customer first. We will assist the customer with a verified request where our role and agreement require it. For information SaaSTaxCalc controls, email <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> or use our <Link href="/contact/">contact form</Link>. Tell us the right you want to exercise and the email address or workspace involved. Do not send a full tax ID, password, or certificate as proof. We may ask for reasonable information to verify your identity or authority and will use it only to handle the request.
        </p>
        <p>
          You can unsubscribe from optional deadline emails using the link in the message. This does not stop service messages needed for account security, billing, or a workflow requested by your organization. If you consented to optional marketing, you can withdraw that consent at any time without affecting the requested readiness report.
        </p>
        <h3>Legal bases where GDPR applies</h3>
        <p>
          For information SaaSTaxCalc controls, we rely on the service contract, legitimate interests in security and reliable support, legal obligations, or consent where required. The ECM customer decides and documents the lawful basis for buyer information it controls. You may withdraw consent at any time; withdrawal does not affect earlier lawful processing.
        </p>
      </section>

      <section id="transfers">
        <h2>International processing</h2>
        <p>
          SaaSTaxCalc and its providers may process information in the countries where their systems and personnel operate. Vercel delivers pages through a global network; other providers may store or process data in the region selected for their service or in locations used to support it. We do not promise that all information stays in one country. Where a privacy law requires a transfer mechanism or safeguard, we will use the applicable mechanism available under our provider and customer arrangements. Contact us for information about the current provider terms and transfer documentation relevant to your account.
        </p>
        <p>
          If GDPR or UK GDPR applies to information SaaSTaxCalc controls, you may also complain to the data protection authority where you live or work, or where you believe a breach occurred. If your request concerns data controlled by an ECM customer, that customer is the first point of contact.
        </p>
      </section>

      <section id="security">
        <h2>Security and incidents</h2>
        <p>
          We use administrative and technical safeguards designed for a small cloud software service, including HTTPS connections, server-side role checks, private document storage, short-lived signed file links, rate limits, and session revocation after password changes. No service can guarantee that every transmission or storage system is risk-free. Customers should use strong unique passwords, limit team access, and contact us promptly if they suspect an account or upload link has been misused.
        </p>
        <p>
          If we discover an incident affecting personal information, we will investigate, take reasonable steps to contain it, and provide notices required by applicable law and our agreements. See the <Link href="/security/">Security &amp; Data Retention page</Link> for the current overview of product safeguards. It describes technical controls, not a certification of SaaSTaxCalc itself.
        </p>
      </section>

      <section id="children">
        <h2>Children and age limits</h2>
        <p>
          The website and ECM are business services, not services directed to children. We do not knowingly seek personal information from children under 13. If you believe a child provided information directly to SaaSTaxCalc, contact us so we can review and remove it where appropriate. An ECM customer must not upload a child’s information unless it has a lawful reason and has met any applicable requirements.
        </p>
      </section>

      <section id="changes">
        <h2>Changes and contact</h2>
        <p>
          We may update this notice when the service or its data practices change. We will change the “Updated” date above and, when a change materially affects how existing account information is used, provide additional notice where required. Continuing to use a service after an update does not waive rights that the law gives you.
        </p>
        <p>
          For privacy questions, access or deletion requests, or DPA inquiries, contact SaaSTaxCalc at <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>. Please include “Privacy request” in the subject. Do not include passwords, full card details, or unnecessary certificate contents in your message.
        </p>
        <p className="policy-endnote">
          Other useful pages: <Link href="/terms/">Terms of Service</Link>, <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link>, <Link href="/disclaimer/">Tax Disclaimer</Link>, and <Link href="/security/">Security &amp; Data Retention</Link>.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
