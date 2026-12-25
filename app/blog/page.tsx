import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import { getPublishedBlogPosts } from "@/content/blogPosts";
import {
  SITE_URL,
  breadcrumbNode,
  jsonLdScript,
  organizationNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";

export const metadata: Metadata = {
  title: "SaaS Sales Tax Blog (2027) — State Guides, Nexus Updates & Compliance",
  description:
    "Weekly US SaaS sales tax research, state-by-state taxability charts, California SB 122 & Colorado HB 26-1223 updates, and B2B compliance guides.",
  alternates: {
    canonical: "/blog/",
  },
};

export default function BlogIndexPage() {
  const posts = getPublishedBlogPosts().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const blogJsonLd = jsonLdScript([
    organizationNode,
    webSiteNode,
    {
      ...webPageNode({
        path: "/blog/",
        title: "SaaS Sales Tax Blog & Research",
        description:
          "State-by-state SaaS taxability guides, rate updates, and exemption certificate rules for US software teams.",
      }),
      "@type": "CollectionPage",
    },
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog/" },
    ]),
    {
      "@type": "ItemList",
      itemListElement: posts.map((post, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${SITE_URL}/blog/${post.slug}/`,
        name: post.title,
      })),
    },
  ]);

  return (
    <BrandPageShell hideKicker compactMain>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: blogJsonLd }}
      />
      <div className="st-blog-page">
        <nav className="st-blog-crumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span className="st-blog-crumb-sep" aria-hidden="true">›</span>
          <span className="st-blog-crumb-current">Blog</span>
        </nav>

        <header className="st-blog-index-head">
          <h1 className="st-blog-index-title">SaaS Sales Tax Blog &amp; Research</h1>
          <p className="st-blog-index-sub">
            State-by-state SaaS taxability guides, rate updates, and exemption certificate rules for US software teams.
          </p>
        </header>

        <div className="st-blog-index-grid">
          {/* Main Article Feed */}
          <section aria-label="Published blog posts">
            <div className="st-blog-list-header">
              <h2 className="st-blog-list-heading">Guides &amp; Comparisons</h2>
              <span className="st-blog-list-count">
                {posts.length} {posts.length === 1 ? "guide" : "guides"} · 1 comparison
              </span>
            </div>

            <div className="st-blog-cards">
              {posts.map((post) => (
                <article key={post.slug} className="st-blog-card">
                  <div className="st-blog-card-meta">
                    <span className="st-blog-cat-badge">{post.category}</span>
                    <span>{post.publishedAt}</span>
                    <span className="st-blog-meta-dot" aria-hidden="true">·</span>
                    <span>{post.readTime}</span>
                  </div>
                  <h3 className="st-blog-card-title">
                    <Link href={`/blog/${post.slug}/`}>{post.title}</Link>
                  </h3>
                  <p className="st-blog-card-desc">{post.description}</p>
                  <Link href={`/blog/${post.slug}/`} className="st-blog-card-link">
                    Read guide <span aria-hidden="true">→</span>
                  </Link>
                </article>
              ))}

              <article className="st-blog-card">
                <div className="st-blog-card-meta">
                  <span className="st-blog-cat-badge">Exemption Certificates</span>
                  <span>2026-11-23</span>
                  <span className="st-blog-meta-dot" aria-hidden="true">·</span>
                  <span>6 min read</span>
                </div>
                <h3 className="st-blog-card-title">
                  <Link href="/avalara-certcapture-alternative/">
                    Avalara CertCapture Alternative for B2B SaaS (2027)
                  </Link>
                </h3>
                <p className="st-blog-card-desc">
                  Side-by-side 2027 comparison of Avalara CertCapture (now Avalara ECM) versus flat self-serve exemption certificate management for B2B SaaS teams.
                </p>
                <Link href="/avalara-certcapture-alternative/" className="st-blog-card-link">
                  Read comparison <span aria-hidden="true">→</span>
                </Link>
              </article>
            </div>
          </section>

          {/* Compact Calculators & Topics Sidebar */}
          <aside className="st-blog-sidebar" aria-label="Calculators and topics">
            <div className="st-blog-side-card">
              <h2 className="st-blog-side-title">Free 2027 Calculators</h2>
              <ul className="st-blog-tool-list">
                <li>
                  <Link href="/">
                    <span>2027 SaaS Tax Calculator (CA &amp; CO)</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
                <li>
                  <Link href="/california-saas-sales-tax-calculator/">
                    <span>California SB 122 Calculator</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
                <li>
                  <Link href="/colorado-saas-sales-tax-calculator/">
                    <span>Colorado HB 26-1223 Calculator</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
                <li>
                  <Link href="/california-sb-122-5m-direct-pay/">
                    <span>SB 122 $5M Direct-Pay Checker</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
                <li>
                  <Link href="/colorado-negotiated-license-exemption/">
                    <span>CO Negotiated License Test</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              </ul>
            </div>

            <div className="st-blog-side-card">
              <h2 className="st-blog-side-title">Upcoming Coverage</h2>
              <p className="st-blog-side-copy">
                We publish state-by-state SaaS sales tax breakdowns covering Texas (80% rule), New York, Ohio (B2B-only), Maryland (3% enterprise rate), Arizona, and quarterly 2027 CDTFA and Colorado DOR rate updates.
              </p>
              <p className="st-blog-side-copy">
                Comparing automated filing tools? See our{" "}
                <Link href="/best-saas-sales-tax-software/">
                  2027 SaaS Tax Software Comparison
                </Link>
                .
              </p>
            </div>
          </aside>
        </div>
      </div>
    </BrandPageShell>
  );
}
