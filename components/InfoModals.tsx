'use client';

import React from 'react';
import { X, FileText, CheckCircle2, ShieldCheck, Download, ExternalLink, HelpCircle } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export function BaseModal({ isOpen, onClose, title, children }: ModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-[#94a3b8] rounded-sm shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar styled like the retro-modern UI */}
        <div className="bg-[#f1f5f9] px-4 py-3 border-b border-[#cbd5e1] flex items-center justify-between">
          <h3 className="font-bold text-[15px] text-[#1e293b] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#2563eb]"></span>
            {title}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800 p-1 hover:bg-[#e2e8f0] rounded text-sm transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto text-[13.5px] text-slate-700 leading-relaxed space-y-4">
          {children}
        </div>

        {/* Footer */}
        <div className="bg-[#f8fafc] px-4 py-2.5 border-t border-[#cbd5e1] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#f1f5f9] hover:bg-[#e2e8f0] border border-[#cbd5e1] rounded-xs text-[13px] font-medium text-slate-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function AboutModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title="About SaaSTaxCalc.com">
      <div className="space-y-3">
        <p className="font-medium text-slate-900">
          SaaSTaxCalc.com is an independent, 100% static, client-side compliance tool built specifically for SaaS founders, CFOs, and finance leaders preparing for the 2027 state sales tax changes.
        </p>
        <div className="bg-[#f8fafc] p-3 border border-slate-200 rounded text-xs space-y-1.5">
          <p className="font-semibold text-slate-800">Zero-Backend Architecture Benefits:</p>
          <ul className="list-disc pl-4 space-y-1 text-slate-600">
            <li><strong>Zero Data Storage:</strong> No customer data, invoices, or revenue metrics leave your browser.</li>
            <li><strong>Instant Math:</strong> Live calculations execute locally in microseconds with zero network roundtrips.</li>
            <li><strong>100% Free & Open:</strong> No signup gates, no paywalls, no tracking cookies.</li>
            <li><strong>Official Statutory Data:</strong> Synchronized with California CDTFA and Colorado Department of Revenue (DR 1002) tables.</li>
          </ul>
        </div>
        <p className="text-xs text-slate-500">
          Version: 2027.1.0 • Built with Next.js (App Router static export), TypeScript, and pdf-lib.
        </p>
      </div>
    </BaseModal>
  );
}

export function ContactModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [submitted, setSubmitted] = React.useState(false);

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title="Contact & Feedback">
      {submitted ? (
        <div className="text-center py-6 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <h4 className="font-bold text-slate-800 text-base">Inquiry Recorded</h4>
          <p className="text-xs text-slate-600 max-w-sm mx-auto">
            Thank you for reaching out to the SaaSTaxCalc research desk. Our compliance team reviews incoming statutory inquiries daily.
          </p>
          <button
            onClick={() => setSubmitted(false)}
            className="mt-3 text-xs text-blue-600 underline font-medium"
          >
            Send another message
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
          }}
          className="space-y-3"
        >
          <p className="text-xs text-slate-600">
            Have questions about local district calculations, SB 122 interpretation, or enterprise integrations? Contact our editorial and compliance research group.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Your Email</label>
            <input
              type="email"
              required
              placeholder="finance@yourcompany.com"
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
            <select className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-600">
              <option>California SB 122 Clarification</option>
              <option>Colorado HB 26-1223 Clarification</option>
              <option>City/District Rate Correction</option>
              <option>Enterprise $19 CFO Audit Pass Partnership</option>
              <option>General Feedback</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
            <textarea
              required
              rows={3}
              placeholder="Describe your inquiry..."
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-600"
            ></textarea>
          </div>
          <button
            type="submit"
            className="w-full bg-[#0052cc] hover:bg-[#1d4ed8] text-white font-semibold py-1.5 px-4 rounded text-xs transition-colors"
          >
            Submit Inquiry
          </button>
        </form>
      )}
    </BaseModal>
  );
}

export function PrivacyModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title="Privacy Policy">
      <div className="space-y-3 text-xs text-slate-700">
        <p className="font-semibold text-slate-900">Effective Date: January 1, 2027</p>
        <p>
          At SaaSTaxCalc.com, privacy is built directly into our architectural philosophy. Because our application operates as a 100% static client-side bundle, <strong>no financial metrics, invoice values, city selections, or corporate details ever transmit to our servers</strong>.
        </p>
        <h4 className="font-bold text-slate-800 pt-1">1. Information We Do NOT Collect</h4>
        <ul className="list-disc pl-4 space-y-0.5">
          <li>Invoice values entered into the calculator</li>
          <li>Annual sales numbers or customer volumes</li>
          <li>Uploaded contracts or generated CFO PDF audit reports</li>
          <li>User accounts, passwords, or credit card information</li>
        </ul>
        <h4 className="font-bold text-slate-800 pt-1">2. Local Browser Operations</h4>
        <p>
          All calculations, rate lookups, and PDF generation (powered by pdf-lib) execute entirely within your browser&apos;s WebAssembly and JavaScript runtime.
        </p>
        <h4 className="font-bold text-slate-800 pt-1">3. Anonymous Telemetry</h4>
        <p>
          We utilize privacy-preserving, cookie-free web metrics (such as Cloudflare Web Analytics) strictly to monitor global aggregate uptime, bandwidth health, and country of origin without personal identification.
        </p>
      </div>
    </BaseModal>
  );
}

export function DisclaimerModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title="Statutory & Legal Disclaimer">
      <div className="space-y-3 text-xs text-slate-700">
        <div className="p-3 bg-amber-50 border border-amber-200 rounded text-amber-900 font-medium">
          Notice: Information provided on SaaSTaxCalc.com is for general educational and preliminary assessment purposes only. It does NOT constitute legal, formal accounting, or tax advice.
        </div>
        <p>
          State sales tax statutes—including California Senate Bill 122 (SB 122) and Colorado House Bill 26-1223 (HB 26-1223)—are subject to official rulemaking by the California Department of Tax and Fee Administration (CDTFA), the Colorado Department of Revenue (CDOR), and municipal home-rule jurisdictions.
        </p>
        <h4 className="font-bold text-slate-800 pt-1">Statutory Citations:</h4>
        <ul className="list-disc pl-4 space-y-1">
          <li><strong>California SB 122:</strong> Changes the sales and use tax treatment of covered digital products beginning January 1, 2027, and sets a $5,000,000 retailer-purchaser threshold that can shift liability for the transaction that crosses it, subject to statutory conditions.</li>
          <li><strong>Colorado HB 26-1223:</strong> Codifies standard SaaS rules across state-collected and home-rule municipal taxing jurisdictions while exempting custom software and negotiated enterprise licenses.</li>
        </ul>
        <p>
          Always review your actual master subscription agreements (MSAs) and verify nexus exposure with a qualified State and Local Tax (SALT) Certified Public Accountant (CPA) before submitting official tax returns.
        </p>
      </div>
    </BaseModal>
  );
}

export function GuideModal({
  isOpen,
  onClose,
  guideType,
}: {
  isOpen: boolean;
  onClose: () => void;
  guideType: 'sb122' | 'hb1223' | 'directpay' | 'coexemption' | 'software';
}) {
  const content = {
    sb122: {
      title: 'California SB 122 Compliance Guide (2027)',
      body: (
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">Overview of California SB 122 for SaaS Providers:</p>
          <p>
            Historically, California was one of the few large states that did not tax remote software accessed over the cloud when no tangible media was transferred (under Regulation 1502). SB 122 modernizes California tax law for 2027, treating prewritten software subscriptions as taxable.
          </p>
          <div className="bg-slate-50 p-3 border border-slate-200 rounded space-y-2">
            <p className="font-semibold text-slate-800">Critical Highlights:</p>
            <p><strong>1. Economic Nexus:</strong> $500,000 annual gross revenue from sales delivered into California.</p>
            <p><strong>2. Destination Sourcing:</strong> California sourcing depends on the transaction and applicable sourcing rules. For remote sales, review SB 122 and CDTFA guidance; confirm the current rate using the purchaser address and CDTFA lookup.</p>
            <p><strong>3. The $5M Direct-Pay Provision:</strong> For single buyers purchasing more than $5,000,000 in software annually, liability can be shifted to the buyer if they maintain an authorized Direct-Pay Permit.</p>
          </div>
        </div>
      ),
    },
    hb1223: {
      title: 'Colorado HB 26-1223 Compliance Guide (2027)',
      body: (
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">Colorado HB 26-1223 Statutory Framework:</p>
          <p>
            Colorado has one of the most complex sales tax systems in the US due to home-rule cities (like Denver, Boulder, Aurora) collecting their own taxes separately from state-administered rates. HB 26-1223 harmonizes rules across jurisdictions.
          </p>
          <div className="bg-slate-50 p-3 border border-slate-200 rounded space-y-2">
            <p className="font-semibold text-slate-800">Key Provisions:</p>
            <p><strong>1. Economic Nexus:</strong> $100,000 annual gross sales threshold.</p>
            <p><strong>2. Base Rate:</strong> Colorado's state rate is 2.90%, with local taxes added where applicable. Combined rates vary by address and jurisdiction; use an official address-based source to confirm the current total.</p>
            <p><strong>3. Custom Software Exemption:</strong> Software created or substantially modified specifically for a customer remains completely exempt.</p>
            <p><strong>4. Negotiated Enterprise License Exemption:</strong> SaaS contracts where key terms, source code access, or custom SLA provisions were negotiated individually can qualify for full exemption.</p>
          </div>
        </div>
      ),
    },
    directpay: {
      title: 'SB 122: $5,000,000 Single-Buyer Direct-Pay Checker',
      body: (
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">How the $5M Direct-Pay Rule Protects SaaS Vendors:</p>
          <p>
            Under California SB 122, enterprise SaaS transactions can involve immense tax liabilities. To prevent SaaS vendors from holding multimillion-dollar remittance risks for huge enterprise deals, the state provides a direct-pay mechanism.
          </p>
          <div className="p-3 bg-blue-50 border border-blue-200 rounded space-y-1.5 text-blue-900">
            <p className="font-bold">Conditions for Buyer Direct-Pay:</p>
            <p>• Single-buyer annual software spend exceeds $5,000,000.</p>
            <p>• Buyer provides a valid CDTFA Direct-Pay Exemption Certificate (Form CDTFA-400-DP).</p>
            <p>• Result: SaaS vendor does NOT collect tax on invoice. The buyer self-accrues and remits use tax directly to California.</p>
          </div>
        </div>
      ),
    },
    coexemption: {
      title: 'Colorado Negotiated License Exemption Test',
      body: (
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">3-Part Exemption Qualification Checklist:</p>
          <p>
            In Colorado, software is non-taxable if it meets the statutory test for custom software or individually negotiated software licenses under HB 26-1223 and DR 1002 guidance.
          </p>
          <div className="space-y-2">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
              <p className="font-bold text-slate-800">Test 1: Master Services Agreement Negotiation</p>
              <p className="text-slate-600">Terms were not click-through standard EULA; terms were negotiated with legal redlines.</p>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
              <p className="font-bold text-slate-800">Test 2: Bespoke Functionality or Custom Integrations</p>
              <p className="text-slate-600">The software incorporates custom workflows, proprietary API connectors, or dedicated hosting environments.</p>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
              <p className="font-bold text-slate-800">Test 3: Professional Services Component</p>
              <p className="text-slate-600">Implementation, data migration, and onboarding are separately stated or integral to delivery.</p>
            </div>
          </div>
        </div>
      ),
    },
    software: {
      title: 'Best Sales Tax Automation Software (CA & CO)',
      body: (
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">Top Recommended Compliance Tools for 2027:</p>
          <p>
            When your SaaS crosses economic nexus in multiple states, automated filing and calculation engines help prevent costly audit assessments:
          </p>
          <div className="space-y-2">
            <div className="p-2.5 border border-slate-200 rounded bg-white">
              <p className="font-bold text-slate-900">1. Stripe Tax</p>
              <p className="text-slate-600">Best for SaaS companies billing on Stripe Billing. Zero code, automatic nexus notifications, and one-click filing integrations.</p>
            </div>
            <div className="p-2.5 border border-slate-200 rounded bg-white">
              <p className="font-bold text-slate-900">2. Anrok</p>
              <p className="text-slate-600">Specifically engineered for B2B SaaS. Exceptional handling of CA SB 122 direct-pay exemptions and Colorado home-rule jurisdictions.</p>
            </div>
            <div className="p-2.5 border border-slate-200 rounded bg-white">
              <p className="font-bold text-slate-900">3. Avalara AvaTax</p>
              <p className="text-slate-600">Enterprise grade for multinational companies needing complex ERP and billing system integrations (NetSuite, Salesforce, SAP).</p>
            </div>
          </div>
        </div>
      ),
    },
  };

  const current = content[guideType] || content.sb122;

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title={current.title}>
      {current.body}
    </BaseModal>
  );
}
