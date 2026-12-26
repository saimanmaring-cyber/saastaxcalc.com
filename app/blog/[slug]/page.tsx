import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BrandPageShell from "@/components/layout/BrandPageShell";
import BlogEmailCapture from "@/components/marketing/BlogEmailCapture";
import ManagedServiceBox from "@/components/marketing/ManagedServiceBox";
import { getBlogPostBySlug, getPublishedBlogPosts } from "@/content/blogPosts";

// Let a due scheduled post become available without another deployment.
export const revalidate = 60;
// Scheduled slugs are omitted from build-time params and rendered after their release time.
export const dynamicParams = true;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return getPublishedBlogPosts().map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) return {};

  return {
    title: {
      absolute: post.metaTitle,
    },
    description: post.description,
    alternates: {
      canonical: `/blog/${post.slug}/`,
    },
    openGraph: {
      type: "article",
      title: post.metaTitle,
      description: post.description,
      url: `https://saastaxcalc.com/blog/${post.slug}/`,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt || post.modifiedAt || post.publishedAt,
      images: [
        {
          url: "https://saastaxcalc.com/opengraph-image",
          width: 1200,
          height: 675,
          alt: post.metaTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@saastaxcalc",
      creator: "@saastaxcalc",
      title: post.metaTitle,
      description: post.description,
      images: ["https://saastaxcalc.com/opengraph-image"],
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    notFound();
  }

  const lastUpdated = post.updatedAt || post.modifiedAt || post.publishedAt;
  const formattedUpdated = new Date(`${lastUpdated}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  const totalTocItems = post.sections.length + (post.faqs.length > 0 ? 1 : 0);

  const assessmentSectionIdx = Math.max(1, Math.floor(post.sections.length / 3) - 1);
  const ecmSectionIdx = Math.max(
    assessmentSectionIdx + 2,
    Math.min(post.sections.length - 2, Math.floor((post.sections.length * 2) / 3) - 1)
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: "https://saastaxcalc.com/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Blog",
            item: "https://saastaxcalc.com/blog/",
          },
          {
            "@type": "ListItem",
            position: 3,
            name: post.breadcrumbLabel || post.title,
            item: `https://saastaxcalc.com/blog/${post.slug}/`,
          },
        ],
      },
      {
        "@type": "Article",
        headline: post.title,
        description: post.description,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.modifiedAt || post.publishedAt,
        image: "https://saastaxcalc.com/opengraph-image",
        mainEntityOfPage: `https://saastaxcalc.com/blog/${post.slug}/`,
        author: {
          "@type": "Organization",
          name: "SaaSTaxCalc Editorial",
          url: "https://saastaxcalc.com/about/",
        },
        publisher: {
          "@type": "Organization",
          name: "SaaSTaxCalc.com",
          url: "https://saastaxcalc.com/",
          logo: {
            "@type": "ImageObject",
            url: "https://saastaxcalc.com/logo-square.webp",
          },
        },
      },
      ...(post.faqs.length > 0
        ? [
            {
              "@type": "FAQPage",
              mainEntity: post.faqs.map((faq) => ({
                "@type": "Question",
                name: faq.q,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: faq.a,
                },
              })),
            },
          ]
        : []),
    ],
  };

  const tocLinks = (
    <ol className="st-blog-toc-list">
      {post.sections.map((sec, idx) => (
        <li key={sec.id}>
          <a href={`#${sec.id}`}>
            <span className="st-blog-toc-num">{String(idx + 1).padStart(2, "0")}</span>
            <span>{sec.heading}</span>
          </a>
        </li>
      ))}
      {post.faqs.length > 0 && (
        <li>
          <a href="#blog-faq">
            <span className="st-blog-toc-num">
              {String(post.sections.length + 1).padStart(2, "0")}
            </span>
            <span>Frequently asked questions</span>
          </a>
        </li>
      )}
    </ol>
  );

  return (
    <BrandPageShell hideKicker compactMain>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="st-blog-page">
        <nav className="st-blog-crumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span className="st-blog-crumb-sep" aria-hidden="true">›</span>
          <Link href="/blog/">Blog</Link>
          <span className="st-blog-crumb-sep" aria-hidden="true">›</span>
          <span className="st-blog-crumb-current">{post.breadcrumbLabel || post.category}</span>
        </nav>

        {/* Compact Unified Hero */}
        <header className="st-blog-hero">
          <div className="st-blog-hero-meta">
            <span className="st-blog-cat-badge">{post.category}</span>
            <span>
              By <Link href="/about/">SaaSTaxCalc Editorial</Link>
            </span>
            <span className="st-blog-meta-dot" aria-hidden="true">·</span>
            <span>
              Updated <time dateTime={lastUpdated}>{formattedUpdated}</time>
            </span>
            <span className="st-blog-meta-dot" aria-hidden="true">·</span>
            <span>{post.readTime}</span>
          </div>

          <h1 className="st-blog-hero-title">{post.title}</h1>
          <p className="st-blog-hero-desc">{post.description}</p>

          {post.heroStats && post.heroStats.length > 0 && (
            <div className="st-blog-stats-strip" aria-label="Key compliance dates and summary">
              {post.heroStats.map((stat) => (
                <div key={stat.label} className="st-blog-stat-cell">
                  <span className="st-blog-stat-label">{stat.label}</span>
                  <strong className="st-blog-stat-val">{stat.value}</strong>
                </div>
              ))}
            </div>
          )}
        </header>

        <aside className="st-blog-note">
          <strong>About this guide:</strong>
          Rules and rates can change, and tax treatment depends on the transaction. Confirm your facts with a qualified advisor and the relevant tax authority.
        </aside>

        {/* Mobile Collapsible Table of Contents (collapsed by default to save vertical space) */}
        <details className="st-blog-toc-mobile">
          <summary>
            <span className="st-blog-toc-mobile-left">
              <span>In this guide</span>
              <span className="st-blog-toc-count">{totalTocItems} sections</span>
            </span>
            <span className="st-blog-toc-mobile-toggle" aria-hidden="true" />
          </summary>
          <div className="st-blog-toc-mobile-body">
            {tocLinks}
            <Link href="/blog/" className="st-blog-toc-back">
              ← All guides
            </Link>
          </div>
        </details>

        <div className="st-blog-shell">
          {/* Desktop Sticky Rail */}
          <aside className="st-blog-toc-desktop" aria-label="On this page">
            <div className="st-blog-toc-head">
              <span>In this guide</span>
              <span className="st-blog-toc-count">{String(totalTocItems).padStart(2, "0")}</span>
            </div>
            {tocLinks}
            <Link href="/blog/" className="st-blog-toc-back">
              ← All guides
            </Link>
          </aside>

          {/* Main Article Paper */}
          <article className="st-blog-article">
            {/* Quick Answer Box */}
            {post.quickSummary.length > 0 && (
              <div className="st-blog-quick">
                <div className="st-blog-quick-title">Quick Answer</div>
                <ul>
                  {post.quickSummary.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Inline email capture — primary blog conversion point */}
            <BlogEmailCapture slug={post.slug} />

            {/* Article Sections */}
            {post.sections.map((sec, idx) => (
              <React.Fragment key={sec.id}>
                <section
                  id={sec.id}
                  className={`st-blog-section${idx === 0 ? " st-blog-section--first" : ""}`}
                >
                  <h2 className="st-blog-h2">
                    <span className="st-blog-sec-badge">{String(idx + 1).padStart(2, "0")}</span>
                    <span>{sec.heading}</span>
                  </h2>

                  {sec.paragraphs.map((p, pIdx) => (
                    <p key={pIdx}>{p}</p>
                  ))}

                  {sec.image && (
                    <figure className="st-blog-figure">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sec.image.src}
                        alt={sec.image.alt}
                        width={1200}
                        height={675}
                        decoding="async"
                      />
                      <figcaption>{sec.image.caption}</figcaption>
                    </figure>
                  )}

                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="st-blog-bullets">
                      {sec.bullets.map((b, bIdx) => (
                        <li key={bIdx}>{b}</li>
                      ))}
                    </ul>
                  )}

                  {/* Worked Invoice / Method Cards */}
                  {sec.examples && sec.examples.length > 0 && (
                    <div
                      className={`st-blog-examples${sec.examples.length === 3 ? " st-blog-examples--3" : ""}`}
                    >
                      {sec.examples.map((ex) => (
                        <div key={ex.title} className="st-blog-example-card">
                          <div className="st-blog-example-head">{ex.title}</div>
                          <div className="st-blog-example-body">
                            {ex.lines.map((line, lIdx) => (
                              <p key={lIdx}>{line}</p>
                            ))}
                            <div className="st-blog-example-result">{ex.result}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Clean Scrollable Table */}
                  {sec.table && (
                    <div className="st-blog-table-shell">
                      <span className="st-blog-table-hint" aria-hidden="true">
                        Swipe table →
                      </span>
                      <div className="st-blog-table-scroll">
                        <table
                          className={`st-blog-table${sec.table.headers.length >= 4 ? " st-blog-table--wide" : ""}`}
                        >
                          <thead>
                            <tr>
                              {sec.table.headers.map((h) => (
                                <th key={h}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {sec.table.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => {
                                  let cellContent: React.ReactNode = cell;
                                  if (cIdx === 0) {
                                    if (cell === "California") {
                                      cellContent = (
                                        <Link href="/california-saas-sales-tax-calculator/">
                                          California (SB 122)
                                        </Link>
                                      );
                                    } else if (cell === "Colorado") {
                                      cellContent = (
                                        <Link href="/colorado-saas-sales-tax-calculator/">
                                          Colorado (HB 26-1223)
                                        </Link>
                                      );
                                    } else {
                                      cellContent = <strong>{cell}</strong>;
                                    }
                                  }
                                  return <td key={cIdx}>{cellContent}</td>;
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Tip / Warning Callout */}
                  {sec.callout && (
                    <div className={`st-blog-callout st-blog-callout--${sec.callout.tone}`}>
                      <strong>{sec.callout.label}:</strong> {sec.callout.text}
                      {sec.id === "jan-2027-ca-co" && (
                        <>
                          {" "}
                          <Link href="/blog/california-sb-122-saas-sales-tax-2027/">
                            Read the California guide →
                          </Link>
                        </>
                      )}
                    </div>
                  )}

                  {sec.quickLinks && sec.quickLinks.length > 0 && (
                    <div className="st-blog-quick-links">
                      {sec.quickLinks.map((ql) => (
                        <Link
                          key={ql.href + ql.label}
                          href={ql.href}
                          className="st-blog-pill-link"
                        >
                          <span>{ql.label}</span>
                          <span aria-hidden="true">→</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                {/* Prominent Managed Service Box on highest-traffic CA & FL posts */}
                {idx === 0 &&
                  (post.slug === "florida-dr-13-annual-resale-certificate-2027" ||
                    post.slug === "california-sb-122-saas-sales-tax-2027") && (
                    <ManagedServiceBox
                      contextNote={
                        post.slug === "florida-dr-13-annual-resale-certificate-2027"
                          ? "Chasing annual Florida DR-13 renewals before December 31? Let our team audit your current certificate folder or handle buyer follow-ups every year."
                          : "Preparing for California SB 122 before January 1, 2027? Hand off your CDTFA-230 resale certificates and $5M direct-pay review to our team."
                      }
                    />
                  )}

                {/* Callout 1: 2027 Readiness Check & Playbook (~1/3 through post) */}
                {idx === assessmentSectionIdx && (
                  <div className="st-blog-cta-card">
                    <span className="st-blog-cta-badge">Free 2-minute check + 14-page PDF</span>
                    <h3 className="st-blog-cta-title">
                      Check your 2027 tax exposure and download the playbook
                    </h3>
                    <p>
                      Not sure whether your sales trigger California SB 122 or Colorado HB 26-1223? Take the 7-step readiness check for a custom risk score and download{" "}
                      <strong>The US Exemption Certificate Playbook (14-page PDF)</strong>.
                    </p>
                    <div className="st-blog-cta-actions">
                      <Link href="/readiness-check/" className="st-blog-btn st-blog-btn--primary">
                        Take free 2-min check →
                      </Link>
                      <a
                        href="/The_US_Exemption_Certificate_Playbook.pdf"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="st-blog-btn st-blog-btn--secondary"
                      >
                        Download 14-Page Playbook (PDF)
                      </a>
                    </div>
                  </div>
                )}

                {/* Callout 2: Exemption Certificate Manager (~2/3 through post) */}
                {idx === ecmSectionIdx && (
                  <div className="st-blog-cta-card st-blog-cta-card--sage">
                    <span className="st-blog-cta-badge">Exemption Certificate Manager</span>
                    <h3 className="st-blog-cta-title">
                      Collect and store multi-state exemption certificates
                    </h3>
                    <p>
                      Selling tax-exempt B2B software requires keeping valid resale and exemption certificates on file before an audit. Use one workspace to collect:
                    </p>
                    <ul>
                      <li>
                        <strong>California CDTFA-230</strong> resale certificates and{" "}
                        <Link href="/california-sb-122-5m-direct-pay/">
                          $5M Direct Payment Permits
                        </Link>
                      </li>
                      <li>
                        <strong>Colorado Form DR 5002</strong> standard exemptions and{" "}
                        <Link href="/colorado-negotiated-license-exemption/">
                          negotiated signed MSAs
                        </Link>
                      </li>
                      <li>
                        <strong>Multi-State MPU</strong> seat allocations for distributed teams
                      </li>
                    </ul>
                    <p>
                      Try our <Link href="/">Exemption Certificate Manager (ECM)</Link> with a{" "}
                      <strong>14-day free trial</strong> (plans from $29/mo), built for SaaS founders and controllers.
                    </p>
                  </div>
                )}
              </React.Fragment>
            ))}

            {/* Calculator CTA Box */}
            <div className="st-blog-cta-card st-blog-cta-card--sage">
              <h3 className="st-blog-cta-title">
                Test your own numbers (Free 2027 Calculator + PDF Export)
              </h3>
              <p>
                Enter any invoice amount and annual state sales to check California SB 122 or Colorado HB 26-1223 rates, nexus status, and download a 1-page PDF summary.
              </p>
              <div className="st-blog-cta-actions">
                <Link
                  href="/california-saas-sales-tax-calculator/"
                  className="st-blog-btn st-blog-btn--primary"
                >
                  Open 2027 calculator
                </Link>
                <Link
                  href="/best-saas-sales-tax-software/"
                  className="st-blog-btn st-blog-btn--secondary"
                >
                  Compare tax software
                </Link>
              </div>
            </div>

            {/* SSR-Rendered FAQs */}
            {post.faqs.length > 0 && (
              <div className="st-blog-faq">
                <h2 id="blog-faq" className="st-blog-faq-title">
                  {post.faqHeading || "Frequently Asked Questions"}
                </h2>
                <div className="st-blog-faq-list">
                  {post.faqs.map((faq, idx) => (
                    <details key={idx} className="st-blog-faq-item">
                      <summary>{faq.q}</summary>
                      <p className="st-blog-faq-ans">{faq.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            )}

            {post.disclaimer && (
              <aside className="st-blog-disclaimer">
                <strong>Disclaimer:</strong> {post.disclaimer}
              </aside>
            )}

            {/* About the Author Box */}
            <div className="st-blog-author">
              <div className="st-blog-author-top">
                <span className="st-blog-author-avatar" aria-hidden="true">
                  S
                </span>
                <div>
                  <div className="st-blog-author-name">SaaSTaxCalc Team</div>
                  <div className="st-blog-author-role">
                    Founder &amp; Independent Developer, SaaSTaxCalc.com
                  </div>
                </div>
              </div>
              <p>
                The SaaSTaxCalc team builds and maintains SaaSTaxCalc.com&apos;s 2027 US SaaS sales tax calculators, state rate tables, and Exemption Certificate Manager.
              </p>
              <div className="st-blog-author-links">
                <Link href="/about/">About SaaSTaxCalc</Link>
                <a href="mailto:support@saastaxcalc.com">Report a rate update</a>
              </div>
            </div>

            {/* Sources */}
            <p className="st-blog-sources">
              Sources and further reading:{" "}
              {post.sources.map((src, idx) => (
                <span key={src.url}>
                  <a href={src.url} target="_blank" rel="noopener noreferrer">
                    {src.label}
                  </a>
                  {idx < post.sources.length - 1 ? " · " : ""}
                </span>
              ))}
              . Back to <Link href="/blog/">all Blog guides</Link>.
            </p>
          </article>
        </div>
      </div>
    </BrandPageShell>
  );
}
