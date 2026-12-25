import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import "@/components/layout/PolicyPages.css";
import {
  breadcrumbNode,
  jsonLdScript,
  organizationNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";

export interface PolicyNavItem {
  id: string;
  label: string;
}

export function PolicyPageLayout({
  eyebrow = "SAASTAXCALC / POLICIES",
  canonicalPath,
  title,
  description,
  effectiveDate,
  lastUpdated,
  contents,
  children,
}: {
  eyebrow?: string;
  canonicalPath?: string;
  title: string;
  description: string;
  effectiveDate?: string;
  lastUpdated: string;
  contents: PolicyNavItem[];
  children: React.ReactNode;
}) {
  const jsonLd = canonicalPath
    ? jsonLdScript([
        organizationNode,
        webSiteNode,
        webPageNode({ path: canonicalPath, title, description }),
        breadcrumbNode([
          { name: "Home", path: "/" },
          { name: title, path: canonicalPath },
        ]),
      ])
    : null;

  return (
    <BrandPageShell wide eyebrow={eyebrow}>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
      )}
      <header className="policy-hero">
        <div className="policy-hero-copy">
          <p className="policy-overline">Clear terms for the tools you use</p>
          <h1 className="hero-title">{title}</h1>
          <p className="hero-sub">{description}</p>
        </div>
        <dl className="policy-dates">
          {effectiveDate && (
            <div>
              <dt>Effective</dt>
              <dd>{effectiveDate}</dd>
            </div>
          )}
          <div>
            <dt>Updated</dt>
            <dd>{lastUpdated}</dd>
          </div>
        </dl>
      </header>

      <div className="policy-related" aria-label="Other policies">
        <span>Related</span>
        <Link href="/privacy-policy/">Privacy</Link>
        <Link href="/terms/">Terms</Link>
        <Link href="/refund-policy/">Refunds</Link>
        <Link href="/disclaimer/">Tax disclaimer</Link>
        <Link href="/security/">Security</Link>
      </div>

      <div className="policy-doc-grid">
        <nav className="policy-toc" aria-label={`${title} contents`}>
          <h2>On this page</h2>
          <ol>
            {contents.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`}>{item.label}</a>
              </li>
            ))}
          </ol>
          <div className="policy-toc-contact">
            Questions about this page?
            <a href="mailto:support@saastaxcalc.com">Email support</a>
          </div>
        </nav>
        <article className="policy-article">{children}</article>
      </div>
    </BrandPageShell>
  );
}
