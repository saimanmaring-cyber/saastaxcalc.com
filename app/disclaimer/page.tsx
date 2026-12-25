import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPageLayout, type PolicyNavItem } from "@/components/layout/PolicyPageLayout";

export const metadata: Metadata = {
  title: "Tax, Legal & Affiliate Disclaimer — SaaSTaxCalc.com",
  description:
    "Limits and sources for SaaSTaxCalc tax calculators, educational content, certificate workflow tools, and any affiliate or referral links.",
  alternates: { canonical: "/disclaimer/" },
};

const contents: PolicyNavItem[] = [
  { id: "purpose", label: "Purpose and audience" },
  { id: "not-advice", label: "Not professional advice" },
  { id: "changing-law", label: "Changing law and guidance" },
  { id: "california", label: "California digital products and $5M rule" },
  { id: "colorado", label: "Colorado downloadable software" },
  { id: "rates", label: "Rates, nexus, and local boundaries" },
  { id: "certificates", label: "Certificates and ECM" },
  { id: "sources", label: "Sources and corrections" },
  { id: "affiliate", label: "Affiliate and referral disclosure" },
  { id: "third-party", label: "Third-party links" },
  { id: "warranties", label: "No guarantee of results" },
  { id: "contact", label: "Contact and updates" },
];

export default function DisclaimerPage() {
  return (
    <PolicyPageLayout
      canonicalPath="/disclaimer/"
      title="Tax, Legal & Affiliate Disclaimer"
      description="How to read our tax tools, state-law guides, and software comparisons—and what to verify before making a tax or legal decision."
      effectiveDate="December 14, 2026"
      lastUpdated="December 14, 2026"
      contents={contents}
    >
      <p className="policy-note policy-caution">
        SaaSTaxCalc provides general information and software tools, not tax, accounting, or legal advice. Use official sources and a qualified adviser to confirm how a rule applies to your business.
      </p>

      <section id="purpose">
        <h2>Purpose and audience</h2>
        <p>
          SaaSTaxCalc publishes public calculators, rate information, research summaries, educational guides, readiness tools, and the Exemption Certificate Manager (“ECM”). These materials are intended to help SaaS businesses and finance teams organize questions about sales and use tax, economic nexus, digital products, and exemption records. They are not a substitute for reviewing a particular contract, product, invoice, buyer, location, or filing obligation.
        </p>
        <p>
          A page may summarize a law that has been enacted but is not yet effective, a proposed regulation, a published agency notice, or an administrative interpretation. We try to identify the date and source for important material, but tax law and agency guidance can change. The current official source and enacted text control over any summary on this site.
        </p>
      </section>

      <section id="not-advice">
        <h2>Not professional advice</h2>
        <p>
          Nothing on SaaSTaxCalc is individualized legal advice, tax advice, accounting advice, investment advice, or a recommendation to take a particular filing position. SaaSTaxCalc is not a law firm or a CPA firm. Use of a calculator, guide, readiness assessment, email, sample form, support response, or ECM feature does not create an attorney-client, accountant-client, fiduciary, or tax-preparer relationship.
        </p>
        <p>
          Sales-tax treatment depends on the transaction and the people involved. Relevant facts may include the legal identity of a seller and purchaser, where a product is delivered or used, the nature of the software or service, how a contract was negotiated and signed, whether a reseller is involved, the seller’s physical presence, a purchaser’s status, prior purchases from the same vendor, and local jurisdiction boundaries. An online questionnaire cannot collect every fact that a professional would need to give advice.
        </p>
        <p>
          Before relying on a result, confirm the governing law, official rate, filing date, registration requirement, certificate form, and contract language with the applicable tax authority or a qualified CPA or state-and-local-tax attorney. Do not use a general website estimate as the sole basis to collect, omit, or remit tax.
        </p>
      </section>

      <section id="changing-law">
        <h2>Changing law and guidance</h2>
        <p>
          The site includes material about California Senate Bill 122 (SB 122) and Colorado House Bill 26-1223 (HB 26-1223), which establish changes scheduled to apply from January 1, 2027. The scope and operation of those laws may depend on regulations, agency notices, transition rules, later amendments, and court decisions. A signed bill summary does not resolve every fact-specific question.
        </p>
        <p>
          Where a guide refers to proposed or emergency regulations, it should not be read as if every proposal has become final. Check the regulator’s current materials before applying a proposed interpretation. We may update a page after a material agency change, but we do not guarantee that every page is updated immediately when a government source changes.
        </p>
      </section>

      <section id="california">
        <h2>California digital products and the $5 million rule</h2>
        <p>
          California SB 122 expands the state’s sales and use tax rules for certain digital products transferred electronically or accessed remotely, effective January 1, 2027, subject to statutory definitions, exclusions, sourcing rules, and later administrative guidance. Whether a particular SaaS subscription, software license, service bundle, or contract is covered depends on its facts. Do not assume every digital service is taxable or that an exemption applies solely because a product is called SaaS.
        </p>
        <p>
          The $5 million provision is not a stand-alone “large invoice exemption.” Under the enacted rule, the threshold is measured by qualifying digital-product sales or purchases from a retailer to the same purchaser in the aggregate during the applicable calendar year. For 2027, the statute refers to the current calendar year; beginning in 2028, the current or preceding calendar year applies. The transaction that causes the purchaser to cross the threshold is included in the rule. A purchaser subject to the direct-payment requirement must obtain the applicable Use Tax Direct Payment Permit and provide the retailer a valid Use Tax Direct Payment Exemption Certificate; insurers are treated separately under the statute.
        </p>
        <p>
          The threshold therefore requires vendor-by-vendor and purchaser-by-purchaser tracking. A single invoice below $5 million may still be part of an aggregate that crosses the threshold. Conversely, a transaction cannot be classified from its invoice amount alone without checking the purchaser, product, prior qualifying purchases, effective year, and applicable statutory exclusions. See the current <a href="https://cdtfa.ca.gov/lawguides/vol1/sutl/6201-55.html" target="_blank" rel="noopener noreferrer">CDTFA text of Revenue and Taxation Code section 6201.55</a> and the <a href="https://cdtfa.ca.gov/industry/retailers-and-purchasers-of-digital-products/retailers.htm" target="_blank" rel="noopener noreferrer">CDTFA guide for retailers and purchasers</a> before acting.
        </p>
        <p>
          The statute’s use of “retailer” and “purchaser” matters. A business should not combine unrelated vendors’ sales into one threshold calculation, and should not assume that a corporate parent’s purchases automatically count for every affiliate. Confirm who is the purchaser under the transaction documents and how the retailer is identified under the law. Related entities, contract assignments, resellers, and bundled purchases can raise questions that a public calculator cannot resolve.
        </p>
        <p>
          For example, if the same retailer has already sold a purchaser $4.8 million in qualifying digital products during 2027, another qualifying purchase may cause the aggregate to pass $5 million. The amount and treatment of the transaction that crosses the line depend on the statute and current guidance; it is not safe to treat only the portion above $5 million as the threshold event. A buyer and seller should retain their transaction records and review the permit and certificate requirements before the retailer changes its collection treatment.
        </p>
        <p>
          Beginning in 2028, the statute also looks to the preceding calendar year. That means a purchaser’s status can depend on activity with the retailer in the prior year, even before that year’s new purchases have accumulated. The dollar amount is subject to statutory adjustment in later years. Recheck the official source each year rather than carrying a threshold worksheet forward unchanged.
        </p>
        <p>
          If an article or interactive checker on this site describes the $5 million rule using a single invoice as shorthand, use the statute and current CDTFA guidance instead. An ECM certificate reminder or repository is not a substitute for confirming that the purchaser has a permit and that its certificate is valid for the transaction.
        </p>
      </section>

      <section id="colorado">
        <h2>Colorado downloadable software</h2>
        <p>
          Colorado HB 26-1223 changes the treatment of downloaded software beginning January 1, 2027. The enacted bill narrows the existing exemption so that qualifying software governed by a negotiable license agreement or developed for use by a particular user remains exempt under the described provision, while other software available for repeated sale and license may be taxable. The exact result depends on the statutory terms, the transaction, and the applicable state or local tax base.
        </p>
        <p>
          A checkbox, click-through, or standard form is not automatically an individually negotiated license. A company should review the actual signed agreement, the negotiation record, product development facts, and any relevant guidance. Do not rely on a sales representative’s label or a marketing description as proof that the statutory requirements are met.
        </p>
        <p>
          Colorado has state-collected jurisdictions and self-collecting home-rule jurisdictions. A state-level exemption or definition may not answer every city question. Confirm the city, county, district, sourcing facts, and current Colorado Department of Revenue guidance. The official bill page is available from the <a href="https://leg.colorado.gov/bills/hb26-1223" target="_blank" rel="noopener noreferrer">Colorado General Assembly</a>.
        </p>
        <p>
          Businesses applying the 2027 change should preserve the version of the license agreement in force for each sale and evidence of any negotiation or customer-specific development. A later template change may not establish what governed an earlier transaction. Keep the relevant order form, product description, deployment details, and written communications together so a tax adviser can assess the transaction using its actual facts.
        </p>
      </section>

      <section id="rates">
        <h2>Rates, nexus, and local boundaries</h2>
        <p>
          Rate tables and nexus checkers are planning aids, not a determination that a seller must or need not collect tax. Rates can change by effective date and can vary across city, county, transit, and special-district boundaries. ZIP codes and city names do not always identify one combined rate. An address near a boundary may need a street-level jurisdiction lookup.
        </p>
        <p>
          Economic-nexus thresholds are only one part of a registration analysis. Physical presence, employee or contractor activity, inventory, marketplace rules, affiliate activity, prior-year sales, the product sold, and state-specific definitions can affect the result. A threshold displayed on the site may not use the same measurement period, exclusions, or sales denominator that applies to your situation. Confirm the rule with the relevant revenue department before deciding not to register or collect.
        </p>
        <p>
          We compile public rate and legal information from state and local government sources and review it as part of maintaining the site. A compilation can contain a transcription error, omit a boundary detail, or lag a newly published rate. Send a source link and effective date to <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> if you find a suspected error. We will review it; a report does not guarantee a correction or particular timeline.
        </p>
      </section>

      <section id="certificates">
        <h2>Certificates and the Exemption Certificate Manager</h2>
        <p>
          ECM helps a business request, collect, organize, review, and track exemption certificate information. Automated extraction may misread a tax ID, legal name, signature, state, or expiration date. A checklist can find missing fields, but it cannot determine the legal validity of a document, whether a buyer’s purchase qualifies, whether a form is current, or whether a seller has met a state’s good-faith requirements.
        </p>
        <p>
          The workspace’s status labels describe the customer’s workflow. A customer must compare the submitted document with the official form and law, verify the buyer and transaction, make the approval decision, and keep the underlying evidence. An audit export is a way to organize records; it is not an audit defense opinion and does not guarantee that a tax authority will accept a certificate.
        </p>
        <p>
          Electronic signature features record the action taken through the workflow. The availability of a signature record does not guarantee that every signer had authority or that a particular state accepts that signature for every certificate type. The customer must confirm applicable signature, retention, and transaction requirements.
        </p>
      </section>

      <section id="sources">
        <h2>Sources and corrections</h2>
        <p>
          Where a page relies on an official state statute, department publication, rate table, or form, the page should link to the source or identify it clearly. We encourage users to read the source itself. A source can be amended, replaced, or supplemented after we publish a summary. If the source and our page differ, follow the official source and report the difference to us.
        </p>
        <p>
          Third-party research and vendor statements may help explain a product or practice, but they do not replace a statute or agency position. Dates, product names, rates, pricing, or vendor feature descriptions can become stale. Check the publisher’s current page before relying on a third-party fact.
        </p>
        <p>
          Our calculators and guides may use simplified examples to make a rule easier to follow. A simplified example leaves out facts that do not fit on the page, such as bundled products, resale, multiple points of use, prior transactions, local sourcing, contract amendments, or a purchaser-specific exception. The example explains one set of assumptions; it does not extend the rule to a different transaction.
        </p>
        <p>
          We welcome corrections supported by an official source. Send the affected page, the exact claim, the source link, and the date the source applies to <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>. We review corrections, but we cannot guarantee a specific response time or accept a proposed change without checking the underlying authority.
        </p>
      </section>

      <section id="affiliate">
        <h2>Affiliate and referral disclosure</h2>
        <p>
          Some software comparison or resource pages may contain affiliate or partner referral links. If SaaSTaxCalc receives a commission or other benefit when a reader visits or buys through a link, we will disclose that relationship clearly on or near the page containing the link. A referral does not increase the price you pay unless the page says otherwise. Not every external link is an affiliate link.
        </p>
        <p>
          Commercial relationships do not change statutory text, official rates, or calculator formulas. Product comparisons reflect our editorial judgment and publicly available information at the time they were prepared; they may not cover every vendor, plan, integration, or customer requirement. Before buying, confirm the current price and terms with the vendor. If a page does not clearly disclose a relationship you believe exists, contact us and we will review it.
        </p>
        <p>
          We do not promise that a software comparison is exhaustive, that a vendor will keep a quoted price, or that a product will work with your accounting system. A listing is not a warranty or an endorsement. Read the vendor’s contract and privacy terms, ask for a demonstration using your own requirements, and confirm implementation and support costs before making a purchasing decision.
        </p>
        <p>
          A disclosure must be easy to notice and understand in the context where a referral recommendation appears. A general statement buried on a separate policy page may not give a reader enough information at the point of decision. The Federal Trade Commission explains its expectations in its <a href="https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking" target="_blank" rel="noopener noreferrer">Endorsement Guides questions and answers</a>.
        </p>
        <p>
          Readers should distinguish a paid placement from an independently selected comparison. We aim to identify a material commercial relationship where it exists, but a reader who sees a link without a clear nearby notice should not infer that SaaSTaxCalc has tested every product or verified every vendor claim. Contact us with the page and link if you need us to clarify whether a relationship applies.
        </p>
      </section>

      <section id="third-party">
        <h2>Third-party links</h2>
        <p>
          Our pages may link to government agencies, forms, research, and software providers for reference. We do not control external pages, their availability, the accuracy of their content, or their privacy practices. A link does not mean that the third party endorses SaaSTaxCalc or that we endorse every product or statement on its site.
        </p>
        <p>
          External pages can move or change without notice, and an archived or search-result copy may not reflect the current rule. Check the publication date, effective date, and issuing authority on the linked source. When a government page offers both a summary and enacted text, review the underlying statute or regulation for the controlling language.
        </p>
      </section>

      <section id="warranties">
        <h2>No guarantee of results</h2>
        <p>
          Website content, datasets, calculators, generated reports, and ECM tools are provided for general information and workflow support. To the extent permitted by law, they are provided “as is” and “as available,” without a promise that every rate, classification, estimate, extraction, or reminder will be complete, current, error-free, or suitable for a specific filing or transaction.
        </p>
        <p>
          To the extent permitted by law, SaaSTaxCalc and its operators are not responsible for tax, interest, penalties, missed deadlines, registration obligations, contract outcomes, lost profits, business interruption, or other loss caused by reliance on a general estimate or failure to verify your facts. This does not exclude liability that cannot legally be excluded. See our <Link href="/terms/">Terms of Service</Link> for the terms that apply to use of the service.
        </p>
      </section>

      <section id="contact">
        <h2>Contact and updates</h2>
        <p>
          We may revise this Disclaimer as law, official sources, the website, or the service changes. The date at the top shows when this version was last updated. A revised page does not establish that every prior result was incorrect; it identifies the current notice and the limits that apply to use of the content.
        </p>
        <p>
          Send a question about a rate, legal source, partner disclosure, or tax summary to <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a> or use our <Link href="/contact/">Contact page</Link>. We cannot provide a personal tax or legal opinion through support.
        </p>
        <p className="policy-endnote">
          Read the <Link href="/privacy-policy/">Privacy Policy</Link>, <Link href="/terms/">Terms of Service</Link>, <Link href="/refund-policy/">Refund &amp; Cancellation Policy</Link>, and <Link href="/security/">Security &amp; Data Retention</Link>.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
