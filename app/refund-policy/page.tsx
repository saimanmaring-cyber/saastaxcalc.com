import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPageLayout, type PolicyNavItem } from "@/components/layout/PolicyPageLayout";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy | SaaSTaxCalc.com",
  description:
    "How the ECM 14-day trial works, how to cancel monthly or annual billing, and when SaaSTaxCalc approves refunds.",
  alternates: { canonical: "/refund-policy/" },
};

const contents: PolicyNavItem[] = [
  { id: "scope", label: "Who this policy covers" },
  { id: "trial", label: "14-day trial and first payment" },
  { id: "renewal", label: "Renewal and billing dates" },
  { id: "cancel", label: "How cancellation works" },
  { id: "refund-window", label: "Seven-day refund window" },
  { id: "exceptions", label: "Billing errors and exceptions" },
  { id: "failed", label: "Failed renewal payments" },
  { id: "request", label: "Request a refund" },
  { id: "access", label: "Access and data after cancellation" },
  { id: "questions", label: "Questions and related terms" },
];

export default function RefundPolicyPage() {
  return (
    <PolicyPageLayout
      canonicalPath="/refund-policy/"
      title="Refund & Cancellation Policy"
      description="The trial is free to start. Paid billing begins only after you choose a plan in checkout. Here is how renewal, cancellation, and refund requests work once a subscription is active."
      effectiveDate="December 14, 2026"
      lastUpdated="December 14, 2026"
      contents={contents}
    >
      <p className="policy-note">
        The policy below applies to SaaSTaxCalc ECM subscriptions. Dodo Payments is the merchant of record for checkout and payment processing. You can also review its transaction details in the receipt or customer portal.
      </p>

      <section id="scope">
        <h2>Who this policy covers</h2>
        <p>
          This Refund &amp; Cancellation Policy applies to paid SaaSTaxCalc Exemption Certificate Manager (ECM) plans purchased through our checkout, including Starter, Growth, and CPA / Firm plans billed monthly or annually. It does not apply to a third-party product you buy from another company, or to free public calculators and guides that do not have a subscription charge.
        </p>
        <p>
          Dodo Payments acts as merchant of record for ECM purchases. Dodo provides the payment page, processes the transaction, issues transaction documentation, and handles taxes it is responsible for as merchant of record. SaaSTaxCalc provides ECM access and reviews refund requests under this policy. If your receipt identifies a different product or transaction, contact the support address shown on the receipt as well as <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>.
        </p>
      </section>

      <section id="trial">
        <h2>14-day trial and first payment</h2>
        <p>
          A new ECM workspace begins with a 14-day trial. Creating an account does not ask for a payment card and does not create an automatic charge. You can try the workspace during the trial and decide whether it fits your work.
        </p>
        <p>
          To continue on a paid plan, the workspace owner selects a plan and completes the Dodo checkout flow. Before confirming, review the plan, billing interval, price, currency, any taxes shown, and the date or condition for the first payment. The checkout display and your receipt provide the specific transaction details. A trial ending without a completed paid checkout does not, by itself, authorize an automatic charge.
        </p>
        <p>
          If you have already selected a paid plan during a trial, check the subscription confirmation from Dodo and the Plan &amp; Billing area in your dashboard for the effective billing date. If that date or amount differs from what you understood at checkout, contact us promptly so we can review the transaction.
        </p>
      </section>

      <section id="renewal">
        <h2>Renewal and billing dates</h2>
        <p>
          A paid monthly plan renews monthly. A paid annual plan renews annually. The subscription continues until the owner cancels it. Dodo Payments processes the scheduled transaction and sends the payment documentation. Your subscription page and receipt identify the applicable interval and next renewal date.
        </p>
        <p>
          The amount charged is the price shown at checkout, together with any applicable transaction tax or currency conversion reflected in the payment flow. Promotional pricing, if offered, may apply only for the period stated in that offer. A change to a plan or billing interval can alter the amount or next charge date; review the confirmation screen before accepting it.
        </p>
        <p>
          A renewal is a new charge for the next subscription period. The seven-day refund window below applies to an accidental renewal request as well as to an initial paid charge. It is not limited to annual renewals. A refund request does not automatically cancel future renewals, so cancel separately if you do not want the next billing period.
        </p>
      </section>

      <section id="cancel">
        <h2>How cancellation works</h2>
        <p>
          The workspace owner can cancel from <strong>Dashboard → Settings → Plan, Trial &amp; Billing → Manage Billing &amp; Invoices</strong>, or contact us through the <Link href="/contact/">Contact page</Link>. Team members without owner billing permission cannot cancel a workspace subscription. Keep the confirmation shown after completing a cancellation.
        </p>
        <p>
          The dashboard may offer a cancellation at the end of the current paid period or an immediate cancellation. Read the option shown before confirming. If you choose end-of-period cancellation, paid access generally remains available until the displayed paid-through date and the subscription will not renew after that date. If you choose immediate cancellation, paid access may end when the cancellation is processed. A cancellation does not by itself mean you will receive a refund for unused time.
        </p>
        <p>
          If you cannot sign in, email <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> from the workspace owner’s email address and ask us to cancel. Include the workspace name and the next renewal date if available. We will verify that you have authority before changing billing. A message sent after a renewal has processed does not automatically reverse that charge; use the refund process below as well.
        </p>
      </section>

      <section id="refund-window">
        <h2>Seven-day refund window</h2>
        <p>
          You may request a full refund within seven calendar days after an initial subscription charge or an accidental renewal charge. Examples include a first paid charge that did not meet your needs, or a renewal that you meant to cancel but missed. Contact us within that seven-day period and include enough information for us to locate the transaction. We review requests individually and will confirm the outcome by email.
        </p>
        <p>
          A refund request made during the window covers the charge identified in the request. If you do not want another renewal, cancel the subscription separately. If the next renewal occurs while a request is being reviewed, contact us as soon as you see it so we can review both transactions.
        </p>
        <p>
          The seven days are calendar days, including weekends and holidays. Send your request as soon as possible after the charge appears and retain the message showing when you contacted us. If the seventh day falls on a day when support is unavailable, do not wait until the next business day; submit the request through the contact form or email before the period ends. A request is assessed against the date the payment was processed, not the date a bank statement later closed.
        </p>
        <p>
          After the seven-day window, we generally do not refund partially used billing periods, unused days, or a mid-cycle plan downgrade. You can cancel to stop future renewals. This rule does not remove rights you have under mandatory consumer law or the exceptions for duplicate and billing errors below.
        </p>
      </section>

      <section id="exceptions">
        <h2>Billing errors and exceptions</h2>
        <p>
          We will review verified duplicate charges and charges caused by a technical billing error for a full refund, even when more than seven days have passed. A duplicate means the same subscription period was charged more than once, not separate charges for separate workspaces or billing periods. If we find that a charge was made in error, we will work with Dodo Payments to correct it.
        </p>
        <p>
          We may consider an exception outside the normal window where the law requires it, a serious service failure prevented use of a paid feature, or other circumstances justify review. Please describe what happened and when. We may ask for a receipt, invoice reference, or workspace email, but never send full card numbers or security codes.
        </p>
        <p>
          Refunds are not guaranteed solely because a workspace was not used, a team member did not know about a renewal, a customer did not cancel before the renewal date, or a business changed its internal requirements. We still review the facts and any rights that cannot be waived under applicable law.
        </p>
        <h3>How we review a request</h3>
        <p>
          We compare the request with the transaction record, subscription period, account status, and any relevant support history. We may ask the workspace owner to confirm whether another entity or team member initiated checkout, whether the subscription was already cancelled, and whether the receipt belongs to the workspace identified in the request. This helps us avoid refunding the wrong account or overlooking a duplicate charge. It does not require you to provide a full payment-card number or security code.
        </p>
        <p>
          A payment provider may show a transaction as pending before it is settled. If it is only an authorization hold and never completes, there may be no captured payment for us to refund. The card issuer determines when that hold disappears. If the status is unclear, send the transaction date and provider reference and we will check the payment record before describing it as a completed charge.
        </p>
        <p>
          If you selected the wrong billing interval or plan, tell us as soon as you notice. A mistake does not automatically change the selected subscription or guarantee a refund, but it gives us the information we need to review the charge. Keep the confirmation page and receipt until the account shows the expected plan and renewal date.
        </p>
        <h3>Refunds and cancellation are separate</h3>
        <p>
          Asking for a refund does not automatically stop a subscription from renewing. Cancelling a subscription does not automatically reverse a charge that already went through. If you want both, tell us that in your message and complete the cancellation through the dashboard or ask the workspace owner to do so. We will confirm separately whether the current payment was refunded and whether future renewal has been turned off.
        </p>
        <p>
          A cancellation can be scheduled for the end of the billing period or processed immediately, depending on the option chosen. A refund request does not change the selected cancellation date. If you need the account closed immediately, choose the immediate option when it is presented and confirm the effect on workspace access before proceeding.
        </p>
      </section>

      <section id="failed">
        <h2>Failed renewal payments</h2>
        <p>
          If a renewal payment fails, the workspace enters a five-day grace period while the owner can update payment information or contact support. During the grace period, the workspace remains available for ordinary use where the service permits. If the payment remains unresolved, outbound buyer requests or other paid actions may be paused. A failed payment is not a cancellation; the owner should cancel if they do not want the subscription to renew.
        </p>
        <p>
          If you believe a payment succeeded but the workspace still shows a billing problem, use the billing status refresh in the dashboard or contact us with the receipt reference. Do not submit the card payment again until you have checked whether the original transaction completed, since a repeated checkout can create a second transaction.
        </p>
        <p>
          A failed authorization may appear as a temporary pending item at your bank even if the subscription did not activate. Your card issuer controls when that temporary item disappears. If it becomes a completed charge, send us the receipt or bank reference so we can compare it with Dodo’s transaction record. We cannot release an authorization directly from your bank account.
        </p>
        <p>
          A grace period does not change the subscription’s renewal date or create a second free trial. If you update the payment method during the grace period, check the dashboard afterward to confirm whether the balance cleared and whether outbound actions have resumed. Contact support if the status does not match the provider receipt.
        </p>
      </section>

      <section id="request">
        <h2>Request a refund</h2>
        <p>
          Email <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> or use the <Link href="/contact/">Contact page</Link>. Use “Refund request” as the subject and include:
        </p>
        <ul>
          <li>The workspace owner’s email address and company or firm name.</li>
          <li>The charge date and amount, plus the invoice or receipt reference if available.</li>
          <li>Whether the charge was the first subscription payment, a renewal, or a suspected duplicate.</li>
          <li>A short explanation of the request and whether you also want to cancel future renewals.</li>
        </ul>
        <p>
          We may need to verify the request with Dodo Payments before confirming a refund. If approved, the refund is sent to the original payment method through the payment provider. The date funds appear in your account depends on the provider, payment method, card issuer, or bank; we do not promise a fixed settlement time. We will send a confirmation when the refund is initiated or explain why we could not approve it.
        </p>
        <h3>What to expect after you write</h3>
        <p>
          We aim to acknowledge a support request within one to two business days. Acknowledgment is not approval. We may need more time to confirm which account paid, whether a renewal or cancellation was recorded, and whether the payment provider can reverse the charge. If we need more information, reply to the same email thread so the details stay together.
        </p>
        <p>
          When a refund is approved, the payment provider sends it to the original payment method rather than to a different card or bank account supplied by email. If that account has closed or the payment method is no longer available, contact Dodo Payments using the support route on your receipt. SaaSTaxCalc cannot redirect a refund to a new payment instrument.
        </p>
        <p>
          If only part of a transaction is disputed, identify the exact workspace and billing period. One receipt can cover more than one subscription or transaction item, and cancelling one workspace does not cancel another workspace owned by the same company. We will explain which charge we reviewed so you can compare the decision with your receipt.
        </p>
        <p>
          If your receipt is missing, provide the approximate date, amount, currency, and workspace owner email. Do not send card screenshots that show full account numbers. A masked receipt or the transaction identifier is usually enough to start a search. We may ask you to confirm the company name or subscription interval to distinguish related workspaces.
        </p>
        <p>
          Refund decisions apply to the transaction reviewed and do not change a tax filing or invoice already issued by your business. Keep any credit note or provider confirmation with your accounting records. If your organization needs a particular invoice correction, say so in the request; the payment provider may need to issue revised transaction documentation after a refund.
        </p>
      </section>

      <section id="access">
        <h2>Access and data after cancellation</h2>
        <p>
          Cancelling a paid subscription stops future renewal charges according to the selected cancellation option. It does not necessarily delete the workspace or its records. Depending on the account status, you may retain access through the paid-through date or have access restricted sooner after an immediate cancellation. If the workspace moves to a limited or read-only state, some paid features may no longer be available.
        </p>
        <p>
          Cancellation and deletion are separate. If you want the workspace deleted, the owner should submit a deletion request to support. We verify authority before removing active records and certificate files from primary systems. Some records may remain in provider backups for their normal lifecycle, or be retained where law requires. See the <Link href="/privacy-policy/">Privacy Policy</Link> and <Link href="/security/">Security &amp; Data Retention page</Link> for more detail.
        </p>
        <p>
          Before closing access, export the certificates and workspace records your organization needs. You remain responsible for retaining tax records for the period applicable to your business and transactions.
        </p>
        <h3>Common questions</h3>
        <ul>
          <li><strong>I started a trial and never checked out.</strong> Creating the account alone does not authorize a subscription charge. If you see a charge, send us the receipt details so we can investigate.</li>
          <li><strong>I cancelled but was charged later.</strong> Send the cancellation confirmation and the new charge receipt. We will compare the cancellation timestamp with the renewal transaction.</li>
          <li><strong>I no longer use the workspace.</strong> Unused time after the refund window is not automatically refundable. Cancel the subscription to stop future renewals and request deletion separately if you want the workspace removed.</li>
          <li><strong>I need the invoice or receipt.</strong> Check the billing area and the transaction email from Dodo Payments. If you cannot find it, contact support with the workspace email and charge date.</li>
        </ul>
      </section>

      <section id="questions">
        <h2>Questions and related terms</h2>
        <p>
          This policy is part of the <Link href="/terms/">Terms of Service</Link>. If a mandatory law gives you a refund or cancellation right that differs from this policy, that law applies. If a receipt or Dodo checkout page has a transaction-specific detail, keep it and contact us so we can resolve any conflict.
        </p>
        <p>
          For a subscription question, cancellation request, or refund review, contact SaaSTaxCalc at <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>. We aim to respond to support messages within one to two business days, although a provider investigation may take longer.
        </p>
        <p className="policy-endnote">
          Also see the <Link href="/privacy-policy/">Privacy Policy</Link>, <Link href="/disclaimer/">Tax Disclaimer</Link>, and <Link href="/security/">Security &amp; Data Retention</Link>.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
