import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, PlayCircle } from "lucide-react";
import BrandPageShell from "@/components/layout/BrandPageShell";
import EmailCapture from "@/components/marketing/EmailCapture";
import {
  getLearningGuideBySlug,
  LEARNING_GUIDES,
  OPERATIONAL_FAQS,
} from "@/content/learningCenter";
import {
  SITE_URL,
  breadcrumbNode,
  faqNode,
  jsonLdScript,
  organizationNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";
import "@/components/marketing/LearnCenterStyles.css";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return LEARNING_GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = getLearningGuideBySlug(slug);
  if (!guide) {
    return { title: "Guide Not Found" };
  }
  return {
    title: `${guide.title} — Learning Center`,
    description: guide.summary,
    alternates: {
      canonical: `/learn/${guide.slug}/`,
    },
    openGraph: {
      title: guide.title,
      description: guide.summary,
      url: `/learn/${guide.slug}/`,
      type: "article",
    },
  };
}

export default async function LearnGuidePage({ params }: PageProps) {
  const { slug } = await params;
  const guide = getLearningGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

  const currentIdx = LEARNING_GUIDES.findIndex((g) => g.slug === guide.slug);
  const prevGuide = currentIdx > 0 ? LEARNING_GUIDES[currentIdx - 1] : null;
  const nextGuide =
    currentIdx >= 0 && currentIdx < LEARNING_GUIDES.length - 1
      ? LEARNING_GUIDES[currentIdx + 1]
      : null;

  const relatedFaqs = OPERATIONAL_FAQS.filter((f) => guide.relatedFaqIds.includes(f.id));
  const guidePath = `/learn/${guide.slug}/`;
  const guideJsonLd = jsonLdScript([
    organizationNode,
    webSiteNode,
    webPageNode({
      path: guidePath,
      title: guide.title,
      description: guide.summary,
      dateModified: guide.updatedAt,
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Learning Center", path: "/learn/" },
      { name: guide.shortTitle, path: guidePath },
    ]),
    {
      "@type": "TechArticle",
      headline: guide.title,
      description: guide.summary,
      dateModified: guide.updatedAt,
      mainEntityOfPage: { "@id": `${SITE_URL}${guidePath}#webpage` },
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    ...(relatedFaqs.length > 0
      ? [faqNode(relatedFaqs.map((faq) => ({ q: faq.question, a: faq.answer })))]
      : []),
  ]);

  return (
    <BrandPageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: guideJsonLd }}
      />
      <div className="lc-wrap">
        <nav className="lc-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/learn/">Learning Center</Link>
          <span aria-hidden="true">/</span>
          <span style={{ color: "#1a1a17", fontWeight: 700 }}>{guide.shortTitle}</span>
        </nav>

        <div className="lc-article-grid">
          <article className="lc-article-card">
            <div className="lc-article-meta">
              <span className="lc-article-pill">
                <BookOpen size={12} aria-hidden="true" />
                {guide.category}
              </span>
              <span>{guide.readTime}</span>
              <span aria-hidden="true">/</span>
              <span>Updated {guide.updatedAt}</span>
            </div>

            <h1 className="lc-article-title">{guide.title}</h1>
            <p className="lc-article-lead">{guide.summary}</p>

            <div className="lc-steps-box">
              <h2>Quick steps</h2>
              <ol className="lc-steps-list">
                {guide.keySteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            {guide.sections.map((section) => (
              <section key={section.heading} className="lc-article-section">
                <h2>{section.heading}</h2>
                {section.paragraphs.map((para) => (
                  <p key={para}>{para}</p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="lc-article-bullets">
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}
                {section.callout && (
                  <div className="lc-callout">
                    <div className="lc-callout-title">{section.callout.title}</div>
                    <div className="lc-callout-body">{section.callout.body}</div>
                  </div>
                )}
              </section>
            ))}

            {relatedFaqs.length > 0 && (
              <section className="lc-article-section" aria-label="Related questions">
                <h2>Common questions on this topic</h2>
                <div className="lc-faq-list">
                  {relatedFaqs.map((faq) => (
                    <div key={faq.id} className="lc-faq-item">
                      <div className="lc-faq-item-q">{faq.question}</div>
                      <p className="lc-faq-item-a">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <EmailCapture
              source={`learn:${guide.slug}`}
              idPrefix={`lec-${guide.slug}`}
            />

            <nav className="lc-nav-pager" aria-label="Adjacent guides">
              {prevGuide ? (
                <Link href={`/learn/${prevGuide.slug}/`} className="lc-pager-link">
                  <span className="lc-pager-label">Previous guide</span>
                  <span className="lc-pager-title">{prevGuide.shortTitle}</span>
                </Link>
              ) : (
                <Link href="/learn/" className="lc-pager-link">
                  <span className="lc-pager-label">Back to hub</span>
                  <span className="lc-pager-title">All Learning Center resources</span>
                </Link>
              )}

              {nextGuide ? (
                <Link
                  href={`/learn/${nextGuide.slug}/`}
                  className="lc-pager-link"
                  style={{ textAlign: "right" }}
                >
                  <span className="lc-pager-label">Next guide</span>
                  <span className="lc-pager-title">{nextGuide.shortTitle}</span>
                </Link>
              ) : (
                <Link
                  href="/learn/#glossary"
                  className="lc-pager-link"
                  style={{ textAlign: "right" }}
                >
                  <span className="lc-pager-label">Reference</span>
                  <span className="lc-pager-title">Sales Tax Glossary</span>
                </Link>
              )}
            </nav>
          </article>

          <aside className="lc-side-col">
            <div className="lc-side-card">
              <h2 className="lc-side-title">All guides</h2>
              {LEARNING_GUIDES.map((g) => (
                <Link
                  key={g.slug}
                  href={`/learn/${g.slug}/`}
                  className={`lc-side-link ${g.slug === guide.slug ? "active" : ""}`}
                >
                  <span>{g.shortTitle}</span>
                  <ArrowRight size={13} />
                </Link>
              ))}
              <Link href="/learn/" className="lc-side-back">
                <ArrowLeft size={13} /> Back to Learning Center
              </Link>
            </div>

            <div className="lc-side-card lc-side-card-cta">
              <h2 className="lc-side-title">Try it yourself</h2>
              <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.5, color: "#2f2c22" }}>
                Start a 14-day free trial ($0 today, no credit card needed) or test the sample
                workspace in the sandbox.
              </p>
              <Link href="/exemptions/signup/" className="lc-side-cta-btn">
                Start 14-day free trial <ArrowRight size={13} />
              </Link>
              <Link href="/try/" className="lc-side-secondary-btn">
                <PlayCircle size={14} /> Open demo sandbox
              </Link>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "12px",
                  color: "#3c392e",
                }}
              >
                <CheckCircle2 size={14} color="#24402d" style={{ flexShrink: 0 }} />
                <span>Questions? Email support@saastaxcalc.com</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </BrandPageShell>
  );
}
