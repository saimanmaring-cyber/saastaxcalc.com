import Link from "next/link";
import type { Metadata } from "next";
import { PolicyPageLayout, type PolicyNavItem } from "@/components/layout/PolicyPageLayout";

export const metadata: Metadata = {
  title: "Terms of Service — SaaSTaxCalc.com",
  description:
    "Terms for the SaaSTaxCalc website, tax tools, Exemption Certificate Manager workspace, subscriptions, and customer content.",
  alternates: { canonical: "/terms/" },
};

const contents: PolicyNavItem[] = [
  { id: "agreement", label: "Agreement and service scope" },
  { id: "eligibility", label: "Accounts and authority" },
  { id: "service", label: "How the service works" },
  { id: "customer-content", label: "Customer content and responsibilities" },
  { id: "acceptable-use", label: "Acceptable use" },
  { id: "ownership", label: "Ownership and limited license" },
  { id: "billing", label: "Trials, subscriptions, and payment" },
  { id: "changes", label: "Changes, suspension, and termination" },
  { id: "third-parties", label: "Third-party services" },
  { id: "disclaimers", label: "Disclaimers and liability" },
  { id: "disputes", label: "Questions and disputes" },
  { id: "updates", label: "Updates and contact" },
];

export default function TermsOfServicePage() {
  return (
    <PolicyPageLayout
      canonicalPath="/terms/"
      title="Terms of Service"
      description="These terms explain what SaaSTaxCalc provides, what workspace owners are responsible for, and how trial and paid access work. Please read them before using the tools or creating an ECM account."
      effectiveDate="December 14, 2026"
      lastUpdated="December 14, 2026"
      contents={contents}
    >
      <p className="policy-note">
        SaaSTaxCalc provides software and general information. It does not file returns, give legal or tax advice, or decide whether a buyer is exempt. A customer using ECM remains responsible for its tax and recordkeeping decisions.
      </p>

      <section id="agreement">
        <h2>Agreement and service scope</h2>
        <p>
          These Terms of Service (“Terms”) are an agreement between SaaSTaxCalc (“SaaSTaxCalc,” “we,” “us,” or “our”) and the person or organization using saastaxcalc.com or our Exemption Certificate Manager (“ECM”). “You” means the person accepting these Terms and, when that person acts for a company, the company they represent. If you use the service for an organization, you confirm that you can accept these Terms for it.
        </p>
        <p>
          These Terms apply to the public website, calculators, educational pages and downloadable materials, and the authenticated ECM workspace, including customer, team, certificate, reporting, reminder, and buyer upload workflows. The <Link href="/privacy-policy/">Privacy Policy</Link> explains information handling. The <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link> explains trial, cancellation, and refund rules. If a separate signed agreement or data processing addendum applies to your organization, it controls where it expressly conflicts with these Terms for the subject it covers.
        </p>
        <p>
          By creating an account, accepting an invitation, starting a paid plan, or continuing to use a public tool, you agree to these Terms. If you do not agree, do not create an account or use the service. A minor may not open an ECM account; accounts are intended for business use by adults with authority to act for the organization.
        </p>
      </section>

      <section id="eligibility">
        <h2>Accounts and authority</h2>
        <p>
          You must provide accurate account details, keep your sign-in credentials confidential, and promptly update your information if it changes. You are responsible for activity performed through your account, except where that activity results from our failure to protect it as required by law. Tell us promptly if you believe someone has accessed the account without permission.
        </p>
        <p>
          Workspace owners and administrators may invite team members, assign roles, and control access within the permissions offered by the plan. The owner is responsible for checking that each person should have the access assigned to them, removing access when someone leaves or changes responsibilities, and making sure its team follows these Terms. A team member may not use an owner’s credentials or bypass role restrictions.
        </p>
        <p>
          CPA and firm customers may create additional client workspaces where that feature is included in their plan. The firm is responsible for having authority to act for each client, for keeping each client’s data separate and accurate, and for explaining its service relationship to its clients. Creating a client workspace does not make SaaSTaxCalc the client’s tax adviser or agent.
        </p>
      </section>

      <section id="service">
        <h2>How the service works</h2>
        <p>
          The public website offers calculators, rate tables, checkers, guides, and other materials for planning and education. Calculator outputs depend on the inputs and data available at the time of use. Tax rules, administrative guidance, local rates, sourcing rules, and facts about a transaction can change or differ from the assumptions in a tool. You must confirm an important result against current official guidance and your own facts.
        </p>
        <p>
          ECM is workflow software for organizing exemption-certificate activity. Depending on the plan and current configuration, it may let a customer maintain buyer records, request documents, receive buyer uploads, create or collect forms, store certificates, run administrative checks, track dates, send reminders, manage reviewers, and export workspace information. Features can change as we maintain the service. A feature description is not a promise that a particular tax authority will accept a document or that an audit will reach a particular result.
        </p>
        <p>
          Some features use automated extraction or a workspace assistant. Automated output can be incomplete, mistaken, or based on information that is difficult to read. A person must verify extracted names, tax identifiers, dates, form types, signatures, and other important details against the source record. A status such as “complete,” “valid,” or “approved” describes a customer’s workflow or review result; it is not a determination by SaaSTaxCalc that a sale is legally exempt.
        </p>
        <p>
          We work to keep the service available and to maintain copies that support recovery, but we do not promise uninterrupted access or that every file will remain available in every circumstance. Customers should keep exports or other records where their own policy or law requires a separate copy.
        </p>
      </section>

      <section id="customer-content">
        <h2>Customer content and responsibilities</h2>
        <p>
          “Customer Content” means information, files, records, messages, prompts, and other material that you or a workspace user submits to or generates through the service. Between you and SaaSTaxCalc, you retain your rights in your Customer Content. You give us permission to host, copy, transmit, display, and otherwise process it only as reasonably necessary to provide, secure, troubleshoot, and support the service, follow your instructions, and meet legal obligations.
        </p>
        <p>
          You represent that you have the rights, notices, and permissions needed for you to submit Customer Content and for SaaSTaxCalc to process it for the service. You must not upload information that you are not authorized to use, including a certificate or contact record collected without the authority needed for your business. Do not submit full payment-card data, government identity credentials, medical records, or unrelated sensitive information. Use the fields for their stated business purpose and share only what the workflow needs.
        </p>
        <p>
          You are responsible for the correctness and lawful use of your records, customer notices, certificate requests, reminder recipients, signature process, retention decisions, tax calculations, filings, registrations, tax collections, and exemption decisions. You must check a certificate against the applicable form and transaction, review it before approving, and retain records for the period your organization determines is required. ECM reminders and completeness checks are administrative aids; they do not replace professional judgment or a legal review.
        </p>
        <p>
          You must not use ECM to mislead a buyer about why information is requested, to send unsolicited or unlawful messages, to forge a signature, or to submit a document as genuine when you know it is not. You must respond to buyer requests and privacy rights as the organization responsible for the underlying business record, with our assistance where applicable.
        </p>
      </section>

      <section id="acceptable-use">
        <h2>Acceptable use</h2>
        <p>You may use the service only for lawful business and informational purposes. You agree not to:</p>
        <ul>
          <li>Break applicable law, another person’s rights, or a customer or buyer’s privacy.</li>
          <li>Upload malware, attempt to bypass account permissions, probe systems without written authorization, or interfere with another customer’s use of the service.</li>
          <li>Use a buyer upload link to access, alter, or request records that belong to someone else.</li>
          <li>Use the service to send spam, deceptive requests, forged certificates, or messages to people who have not been properly contacted.</li>
          <li>Copy, resell, rent, sublicense, or exploit the service except where we have agreed in writing or applicable law permits it.</li>
          <li>Reverse engineer or attempt to derive source code, except to the extent a restriction is prohibited by law.</li>
          <li>Use automated tools to overload the site, scrape non-public data, or access the service through another user’s credentials.</li>
        </ul>
        <p>
          Contact us if you need to perform security research. We may investigate suspected misuse and take reasonable steps to protect customers and the service, including limiting a feature or suspending an account as described below.
        </p>
      </section>

      <section id="ownership">
        <h2>Ownership and limited license</h2>
        <p>
          SaaSTaxCalc and its licensors own the website, software, interface, original content, and related intellectual property, except for Customer Content and third-party material. These Terms give you a limited, non-exclusive, non-transferable right to access and use the service for your internal business purposes during the period you are allowed to use it. They do not transfer ownership of the service or give you permission to copy its branding or content for another product.
        </p>
        <p>
          You may download or export records that your account is authorized to access. You are responsible for handling an export securely after it leaves the service. If you send us feedback or suggestions, you permit us to use them to improve our service without restriction or payment, provided that this permission does not give us ownership of your Customer Content.
        </p>
        <p>
          If you believe material on the site infringes your rights, send a description of the material and your contact details to <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>. We may remove or restrict material while we review a report.
        </p>
      </section>

      <section id="billing">
        <h2>Trials, subscriptions, and payment</h2>
        <p>
          A new ECM workspace starts with a 14-day trial. Creating the workspace does not itself require a payment card or authorize a charge. If you decide to continue with a paid plan, you must select a plan and complete the checkout flow. The price, billing interval, trial balance, taxes, and payment timing shown in that checkout are the terms for that purchase. A trial that ends without a paid subscription does not convert into a paid subscription solely because the account was created.
        </p>
        <p>
          Paid plans are billed monthly or annually as selected at checkout and renew automatically until cancelled. Dodo Payments acts as merchant of record for ECM purchases. Its checkout and buyer terms also apply to the payment transaction, payment processing, applicable sales tax, VAT or GST, and invoice. SaaSTaxCalc does not receive full payment-card numbers through the application.
        </p>
        <p>
          The owner can manage billing from the dashboard. A cancellation may be scheduled for the end of the paid billing period or may take effect immediately, depending on the option selected in the dashboard. The dashboard should show the available option and its effect before confirmation. An immediate cancellation may end paid access before the period’s scheduled end; a scheduled cancellation generally leaves access available through the displayed end date. Cancelling prevents future renewal charges but does not automatically issue a refund for a prior charge.
        </p>
        <p>
          If a renewal payment fails, we currently provide a five-day grace period for the workspace owner to resolve billing. If the issue remains unresolved, some paid actions, including outbound buyer requests, may be paused. Stored workspace data is not intentionally deleted just because a renewal failed. Access and export availability may depend on account status and applicable technical controls; contact support if you cannot retrieve a record.
        </p>
        <p>
          Refund eligibility and the way to request a refund are described in our <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link>. If a checkout screen or invoice conflicts with a general summary on this site about the amount or payment timing, contact us before completing the purchase so we can clarify it.
        </p>
      </section>

      <section id="changes">
        <h2>Changes, suspension, and termination</h2>
        <p>
          We may add, change, or discontinue a feature as we maintain the service. If we make a material change to these Terms, we will update the date at the top of the page and provide notice through the service or by email where appropriate. If a change materially affects a paid service, we will provide notice before it takes effect when required by law. Continued use after the effective date of an update means you accept the revised Terms to the extent permitted by law.
        </p>
        <p>
          You may stop using the public site at any time. A workspace owner may cancel a subscription under the billing terms above and may request workspace deletion by contacting support. Deleting a workspace removes active records and associated files from primary systems after we verify authority and complete the request, subject to legal duties and backup retention described in the <Link href="/privacy-policy/">Privacy Policy</Link>. Workspace deletion and subscription cancellation are separate requests; cancelling a subscription does not itself request data deletion.
        </p>
        <p>
          We may limit or suspend access if reasonably needed to protect the service or another person, respond to a security risk, comply with law, address non-payment, or investigate a material breach of these Terms. Where practical, we will tell the owner what happened and what steps can restore access. We may end an account for a serious or repeated breach, or if we stop providing the service. We will not use suspension as a reason to take ownership of Customer Content.
        </p>
        <p>
          After termination, your right to use the service ends. The owner should export records before the account closes if it needs them. Provisions that by their nature should continue—such as ownership, payment amounts already owed, customer responsibilities, disclaimers, liability limits, and dispute terms—remain in effect.
        </p>
      </section>

      <section id="third-parties">
        <h2>Third-party services</h2>
        <p>
          The service connects to providers that support hosting, authentication, file storage, email, analytics, AI features, and billing. Those providers have their own terms and privacy notices. A customer’s use of a provider-backed feature may also be subject to that provider’s conditions. We are not responsible for an independent third-party website or service, its availability, or its separate practices.
        </p>
        <p>
          Links to state agencies, forms, and software vendors are provided for convenience and research. A link does not mean that a government agency, vendor, or professional firm endorses SaaSTaxCalc. We do not control whether a linked page remains current. The user must verify official forms and legal requirements before relying on them.
        </p>
      </section>

      <section id="disclaimers">
        <h2>Disclaimers and liability</h2>
        <p>
          The website and service provide general information and workflow tools. They are not legal, tax, accounting, or financial advice and do not create a professional relationship. We are not a CPA firm or law firm. A calculator estimate, article, readiness score, certificate scan, reminder, or report is not a filing position, legal opinion, or guarantee of exemption. You must consult qualified advisers and official authorities about your facts.
        </p>
        <p>
          To the extent allowed by law, the service is provided “as available” and without implied warranties that the results will be complete, error-free, suitable for a specific purpose, or continuously available. Nothing in these Terms removes a warranty or consumer protection that cannot legally be excluded.
        </p>
        <p>
          To the extent permitted by applicable law, SaaSTaxCalc will not be liable for indirect, incidental, special, exemplary, punitive, or consequential loss, loss of profit or data, business interruption, or tax, interest, or penalties resulting from a user’s tax decision or reliance on a tool. This does not exclude liability that the law does not allow us to exclude, including liability for fraud or intentional misconduct where applicable. The limits in this section apply regardless of the legal theory and even if a remedy does not fully compensate for a loss.
        </p>
        <p>
          To the extent permitted by applicable law, SaaSTaxCalc’s total aggregate liability arising out of or relating to the service or these Terms will not exceed the greater of (a) the total fees you actually paid to SaaSTaxCalc for the service during the twelve (12) months immediately before the event giving rise to the claim, or (b) one hundred US dollars ($100) for free tools or unpaid accounts. Any different cap agreed in a separate signed contract controls according to that contract.
        </p>
      </section>

      <section id="disputes">
        <h2>Questions and disputes</h2>
        <p>
          If you have a problem, contact <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> with the account email and a clear description. We will try to understand the issue and resolve it directly. Please do not include passwords, complete payment-card details, or unnecessary certificate data in a support message.
        </p>
        <p>
          These Terms do not waive rights that mandatory consumer, privacy, or business laws give you. No provision requires arbitration or selects a governing-law state that has not been identified in a signed agreement. If a dispute cannot be resolved informally, the forum and governing law will be determined under applicable law and any valid separate agreement.
        </p>
      </section>

      <section id="updates">
        <h2>Updates and contact</h2>
        <p>
          If a court finds a specific term unenforceable, the remaining terms continue to apply to the extent allowed by law. A delay in enforcing a term does not waive the right to enforce it later. You may not assign your account or these Terms without our written permission, except as part of a permitted business reorganization; we may transfer these Terms as part of a sale or restructuring of the service, subject to applicable law.
        </p>
        <p>
          For questions about these Terms, billing, or an account, contact SaaSTaxCalc at <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> or use the <Link href="/contact/">Contact page</Link>.
        </p>
        <p className="policy-endnote">
          Related pages: <Link href="/privacy-policy/">Privacy Policy</Link>, <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link>, <Link href="/disclaimer/">Tax Disclaimer</Link>, and <Link href="/security/">Security &amp; Data Retention</Link>.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
