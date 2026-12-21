"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileCheck2,
  HelpCircle,
  Search,
  X,
} from "lucide-react";
import {
  GLOSSARY_TERMS,
  LEARNING_GUIDES,
  LEARNING_PATHS,
  LEARNING_TOPICS,
  LearningTopic,
  OPERATIONAL_FAQS,
} from "@/content/learningCenter";

type ActiveTab = "all" | "guides" | "billing" | "faqs" | "glossary" | "paths";
type SortMode = "relevant" | "guides_first" | "faqs_first" | "glossary_az";

interface UnifiedResource {
  id: string;
  kind: "guide" | "faq" | "glossary";
  title: string;
  subtitle: string;
  topic: LearningTopic;
  readTime: string;
  href?: string;
  body?: string;
  example?: string;
  relatedGuideSlug?: string;
  badgeLabel: string;
  orderIndex: number;
}

const WEBSITE_DIRECTORY = [
  {
    group: "Free 2027 Tax Tools",
    links: [
      { label: "CA SB 122 SaaS Tax Calculator", href: "/california-saas-sales-tax-calculator/" },
      { label: "CO HB 26-1223 SaaS Tax Calculator", href: "/colorado-saas-sales-tax-calculator/" },
      { label: "CA $5M Direct-Pay Checker", href: "/california-sb-122-5m-direct-pay/" },
      { label: "CO Negotiated License Test", href: "/colorado-negotiated-license-exemption/" },
      { label: "2027 Tax Readiness Check", href: "/readiness-check/" },
    ],
  },
  {
    group: "Exemption Certificate Manager",
    links: [
      { label: "Exemption Manager Overview", href: "/exemptions/" },
      { label: "Interactive Demo Sandbox", href: "/try/" },
      { label: "Start 14-Day Free Trial", href: "/exemptions/signup/" },
      { label: "Log In to Workspace", href: "/exemptions/login/" },
      { label: "50-State SaaS Tax Blog", href: "/blog/" },
    ],
  },
  {
    group: "Plans, Billing & Support",
    links: [
      { label: "Pricing ($29 / $79 / $149)", href: "/pricing/" },
      { label: "Refund & Cancellation Policy", href: "/refund-policy/" },
      { label: "Security & Data Retention", href: "/security/" },
      { label: "Terms of Service", href: "/terms/" },
      { label: "Contact Support", href: "/contact/" },
    ],
  },
];

export function LearnHubClient() {
  const [query, setQuery] = useState("");
  const [selectedTab, setSelectedTab] = useState<ActiveTab | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<LearningTopic | "ALL">("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("relevant");
  const [expandedId, setExpandedId] = useState<string>("");
  const [activePathId, setActivePathId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const hashTab = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hashchange", onStoreChange);
      return () => window.removeEventListener("hashchange", onStoreChange);
    },
    () => {
      const h = window.location.hash;
      if (h === "#glossary") return "glossary";
      if (h === "#billing") return "billing";
      if (h === "#faqs") return "faqs";
      return null;
    },
    () => null
  );

  const activeTab: ActiveTab = selectedTab ?? hashTab ?? "all";
  const setActiveTab = (tab: ActiveTab) => setSelectedTab(tab);

  useEffect(() => {
    if (
      window.location.hash === "#glossary" ||
      window.location.hash === "#billing" ||
      window.location.hash === "#faqs"
    ) {
      document.getElementById("resources")?.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const allResources = useMemo<UnifiedResource[]>(() => {
    const guideItems: UnifiedResource[] = LEARNING_GUIDES.map((g, idx) => ({
      id: `guide_${g.slug}`,
      kind: "guide",
      title: g.title,
      subtitle: g.summary,
      topic: g.topic,
      readTime: g.readTime,
      href: `/learn/${g.slug}/`,
      badgeLabel: "Guide",
      orderIndex: idx,
    }));

    const faqItems: UnifiedResource[] = OPERATIONAL_FAQS.map((f, idx) => ({
      id: `faq_${f.id}`,
      kind: "faq",
      title: f.question,
      subtitle: f.answer,
      topic: f.topic,
      readTime: "1 min",
      body: f.answer,
      relatedGuideSlug: f.relatedGuideSlug,
      badgeLabel: "FAQ",
      orderIndex: 100 + idx,
    }));

    const glossaryItems: UnifiedResource[] = GLOSSARY_TERMS.map((t, idx) => ({
      id: `term_${t.id}`,
      kind: "glossary",
      title: t.term,
      subtitle: t.definition,
      topic: t.topic,
      readTime: "1 min",
      body: t.definition,
      example: t.example,
      relatedGuideSlug: t.relatedGuideSlug,
      badgeLabel: "Glossary",
      orderIndex: 200 + idx,
    }));

    return [...guideItems, ...faqItems, ...glossaryItems];
  }, []);

  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: allResources.length };
    for (const topic of LEARNING_TOPICS) {
      counts[topic] = allResources.filter((r) => r.topic === topic).length;
    }
    return counts;
  }, [allResources]);

  const billingCount = useMemo(
    () => allResources.filter((r) => r.topic === "Billing, Plans & Payments").length,
    [allResources]
  );

  const activePath = useMemo(
    () => (activePathId ? LEARNING_PATHS.find((p) => p.id === activePathId) || null : null),
    [activePathId]
  );

  const filteredResources = useMemo(() => {
    let list = allResources.filter((item) => {
      if (activeTab === "guides" && item.kind !== "guide") return false;
      if (activeTab === "faqs" && item.kind !== "faq") return false;
      if (activeTab === "glossary" && item.kind !== "glossary") return false;
      if (activeTab === "billing" && item.topic !== "Billing, Plans & Payments") return false;

      if (activePath) {
        if (item.kind !== "guide") return false;
        const slug = item.id.replace("guide_", "");
        if (!activePath.guideSlugs.includes(slug)) return false;
      }

      if (selectedTopic !== "ALL" && item.topic !== selectedTopic) return false;

      if (normalizedQuery) {
        const hay = `${item.title} ${item.subtitle} ${item.body || ""} ${item.example || ""} ${item.topic} ${item.badgeLabel}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });

    if (sortMode === "guides_first") {
      const rank = { guide: 0, faq: 1, glossary: 2 };
      list = [...list].sort((a, b) => rank[a.kind] - rank[b.kind] || a.orderIndex - b.orderIndex);
    } else if (sortMode === "faqs_first") {
      const rank = { faq: 0, guide: 1, glossary: 2 };
      list = [...list].sort((a, b) => rank[a.kind] - rank[b.kind] || a.orderIndex - b.orderIndex);
    } else if (sortMode === "glossary_az") {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }, [allResources, activeTab, activePath, selectedTopic, normalizedQuery, sortMode]);

  const showPathsBlock =
    !normalizedQuery && (activeTab === "all" || activeTab === "paths");

  const jumpToResources = () => {
    document.getElementById("resources")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="lc-shell">
      <header className="lc-public-nav">
        <div className="lc-public-nav-inner">
          <Link href="/" className="lc-public-brand">
            SaaSTaxCalc
          </Link>
          <nav className="lc-public-links" aria-label="Main navigation">
            <Link href="/exemptions/">Exemption Manager</Link>
            <Link href="/california-saas-sales-tax-calculator/">2027 Calculators</Link>
            <Link href="/try/">Demo Sandbox</Link>
            <Link href="/pricing/">Pricing</Link>
            <Link href="/learn/" className="lc-public-link-active">
              Learn
            </Link>
          </nav>
          <div className="lc-public-actions">
            <Link href="/exemptions/login/" className="lc-public-login">
              Log in
            </Link>
            <Link href="/exemptions/signup/" className="lc-public-cta">
              Start free trial
            </Link>
          </div>
        </div>
      </header>

      {/* Solid Warm Yellow Editorial Hero — No Background Image */}
      <section className="lc-banner" aria-label="SaaSTaxCalc Learning Center">
        <div className="lc-banner-grid">
          <div className="lc-banner-copy">
            <h1 className="lc-banner-title">How to use everything on SaaSTaxCalc</h1>
            <p className="lc-banner-sub">
              Clear guides for setting up your exemption workspace, running the free 2027 tax
              calculators, and understanding plans, renewals, and refunds.
            </p>

            <div className="lc-banner-search">
              <Search size={17} className="lc-banner-search-ico" aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guides, billing questions, or tax terms..."
                aria-label="Search guides, billing questions, or tax terms"
              />
              {!query && (
                <kbd className="lc-search-shortcut" aria-hidden="true">
                  ⌘K
                </kbd>
              )}
              {query && (
                <button
                  type="button"
                  className="lc-banner-clear"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="lc-banner-quickpanel" aria-label="Quick start topics">
            <div className="lc-quickpanel-label">Start here</div>
            <button
              type="button"
              className="lc-banner-hl-btn"
              onClick={() => {
                setActivePathId(null);
                setSelectedTopic("ALL");
                setActiveTab("guides");
                jumpToResources();
              }}
            >
              <span className="lc-hl-icon" aria-hidden="true">
                <FileCheck2 size={17} />
              </span>
              <span className="lc-hl-text">
                <span className="lc-banner-hl-title">Using the Exemption Manager</span>
                <span className="lc-banner-hl-sub">
                  Setup, buyer links, reviews, reminders, and Audit ZIPs
                </span>
              </span>
            </button>

            <button
              type="button"
              className="lc-banner-hl-btn"
              onClick={() => {
                setActivePathId(null);
                setSelectedTopic("ALL");
                setActiveTab("billing");
                jumpToResources();
              }}
            >
              <span className="lc-hl-icon" aria-hidden="true">
                <CreditCard size={17} />
              </span>
              <span className="lc-hl-text">
                <span className="lc-banner-hl-title">Plans, billing, and refunds</span>
                <span className="lc-banner-hl-sub">
                  14-day trial, Dodo Payments receipts, canceling, and refunds
                </span>
              </span>
            </button>

            <button
              type="button"
              className="lc-banner-hl-btn"
              onClick={() => {
                setActivePathId(null);
                setSelectedTopic("State Rules & Free Tools");
                setActiveTab("all");
                jumpToResources();
              }}
            >
              <span className="lc-hl-icon" aria-hidden="true">
                <Calculator size={17} />
              </span>
              <span className="lc-hl-text">
                <span className="lc-banner-hl-title">Free 2027 tax calculators</span>
                <span className="lc-banner-hl-sub">
                  CA SB 122, CO HB 26-1223, Direct-Pay, and Readiness Check
                </span>
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Section Filter Bar */}
      <nav className="lc-tabs-bar" aria-label="Learning Center sections">
        <div className="lc-tabs-inner" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            aria-controls="resources"
            className={`lc-tab-item ${activeTab === "all" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("all");
              setActivePathId(null);
            }}
          >
            <span>All</span>
            <span className="lc-tab-pill">{allResources.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "guides"}
            aria-controls="resources"
            className={`lc-tab-item ${activeTab === "guides" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("guides");
              setActivePathId(null);
            }}
          >
            <span>Guides</span>
            <span className="lc-tab-pill">{LEARNING_GUIDES.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "billing"}
            aria-controls="resources"
            className={`lc-tab-item ${activeTab === "billing" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("billing");
              setSelectedTopic("ALL");
              setActivePathId(null);
            }}
          >
            <span>Billing &amp; Payments</span>
            <span className="lc-tab-pill">{billingCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "faqs"}
            aria-controls="resources"
            className={`lc-tab-item ${activeTab === "faqs" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("faqs");
              setActivePathId(null);
            }}
          >
            <span>FAQs</span>
            <span className="lc-tab-pill">{OPERATIONAL_FAQS.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "glossary"}
            aria-controls="resources"
            className={`lc-tab-item ${activeTab === "glossary" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("glossary");
              setActivePathId(null);
            }}
          >
            <span>Glossary</span>
            <span className="lc-tab-pill">{GLOSSARY_TERMS.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "paths"}
            aria-controls="resources"
            className={`lc-tab-item ${activeTab === "paths" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("paths");
            }}
          >
            <span>Learning Paths</span>
          </button>
        </div>
      </nav>

      {/* Main 2-Column Content */}
      <div className="lc-body">
        {/* Left Sidebar: Browse by Topic */}
        <aside className="lc-topic-nav" aria-label="Browse by topic">
          <h2 className="lc-topic-heading">Topics</h2>
          <div className="lc-topic-list">
            <button
              type="button"
              className={`lc-topic-btn ${selectedTopic === "ALL" ? "active" : ""}`}
              onClick={() => {
                setSelectedTopic("ALL");
                setActivePathId(null);
              }}
            >
              <span>All Topics</span>
              <span className="lc-topic-count">{topicCounts.ALL}</span>
            </button>
            {LEARNING_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                className={`lc-topic-btn ${selectedTopic === topic ? "active" : ""}`}
                onClick={() => {
                  setSelectedTopic((prev) => (prev === topic ? "ALL" : topic));
                  setActivePathId(null);
                  if (activeTab === "billing" && topic !== "Billing, Plans & Payments") {
                    setActiveTab("all");
                  }
                }}
              >
                <span>{topic}</span>
                <span className="lc-topic-count">{topicCounts[topic] || 0}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Right Main Column */}
        <div className="lc-main">
          {showPathsBlock && (
            <section className="lc-paths-section" aria-label="Guided learning paths">
              <div className="lc-block-head">
                <div>
                  <h2 className="lc-block-title">Guided paths</h2>
                  <p className="lc-block-sub">
                    Follow a short sequence of guides based on what you need to do today.
                  </p>
                </div>

                {activeTab !== "paths" ? (
                  <button
                    type="button"
                    className="lc-inline-link"
                    onClick={() => setActiveTab("paths")}
                  >
                    See all paths <ArrowRight size={14} />
                  </button>
                ) : activePath ? (
                  <button
                    type="button"
                    className="lc-inline-link"
                    onClick={() => setActivePathId(null)}
                  >
                    Show all guides
                  </button>
                ) : null}
              </div>

              <div className="lc-paths-grid">
                {LEARNING_PATHS.map((path) => {
                  const isSelected = activePathId === path.id;
                  return (
                    <button
                      key={path.id}
                      type="button"
                      className={`lc-path-card ${path.accent} ${isSelected ? "selected" : ""}`}
                      onClick={() => {
                        setActivePathId((prev) => (prev === path.id ? null : path.id));
                        setSelectedTopic("ALL");
                      }}
                    >
                      <div>
                        <h3 className="lc-path-title">{path.title}</h3>
                        <p className="lc-path-desc">{path.description}</p>
                      </div>
                      <div className="lc-path-meta">
                        <span>{path.guideSlugs.length} guides</span>
                        <span aria-hidden="true">/</span>
                        <span>{path.durationLabel}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Searchable, Organized Resource Directory */}
          <section id="resources" role="tabpanel" aria-label="Learning resources">
            <div id="glossary" />
            <div id="billing" />
            <div id="faqs" />

            <div className="lc-block-head">
              <div>
                <h2 className="lc-block-title">
                  {activePath
                    ? activePath.title
                    : activeTab === "guides"
                      ? "Step-by-step guides"
                      : activeTab === "billing"
                        ? "Billing, plans, and payments"
                        : activeTab === "faqs"
                          ? "Common questions"
                          : activeTab === "glossary"
                            ? "Sales tax glossary"
                            : "All guides, FAQs, and terms"}
                </h2>
                <p className="lc-block-sub">
                  {activePath
                    ? `${filteredResources.length} guides in this path. Pick one to read.`
                    : selectedTopic !== "ALL"
                      ? `Showing ${filteredResources.length} item${filteredResources.length === 1 ? "" : "s"} under ${selectedTopic}.`
                      : `Showing ${filteredResources.length} resource${filteredResources.length === 1 ? "" : "s"}. Click any FAQ or term to expand the answer.`}
                </p>
              </div>

              <div className="lc-controls-right">
                {(activePath || selectedTopic !== "ALL" || normalizedQuery || activeTab !== "all") && (
                  <button
                    type="button"
                    className="lc-reset-btn"
                    onClick={() => {
                      setActivePathId(null);
                      setSelectedTopic("ALL");
                      setActiveTab("all");
                      setQuery("");
                    }}
                  >
                    Reset
                  </button>
                )}
                <select
                  className="lc-sort-select"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Sort learning resources"
                >
                  <option value="relevant">Default order</option>
                  <option value="guides_first">Guides first</option>
                  <option value="faqs_first">FAQs first</option>
                  <option value="glossary_az">Alphabetical (A–Z)</option>
                </select>
              </div>
            </div>

            {filteredResources.length === 0 ? (
              <div className="lc-empty-state">
                <p>No guides, FAQs, or glossary terms matched your search.</p>
                <button
                  type="button"
                  className="lc-reset-btn"
                  onClick={() => {
                    setQuery("");
                    setSelectedTopic("ALL");
                    setActivePathId(null);
                    setActiveTab("all");
                  }}
                >
                  Show all resources
                </button>
              </div>
            ) : (
              <div className="lc-resource-list">
                {filteredResources.map((item) => {
                  if (item.kind === "guide" && item.href) {
                    return (
                      <div key={item.id} className="lc-resource-row lc-row-guide">
                        <Link href={item.href} className="lc-resource-trigger">
                          <div className="lc-res-main-cell">
                            <div className="lc-res-top-meta">
                              <span className="lc-type-badge guide">
                                <BookOpen size={12} aria-hidden="true" />
                                {item.badgeLabel}
                              </span>
                              <span className="lc-res-topic">{item.topic}</span>
                              <span className="lc-res-time">{item.readTime}</span>
                            </div>
                            <div className="lc-res-title">{item.title}</div>
                            <div className="lc-res-sub">{item.subtitle}</div>
                          </div>
                          <span className="lc-res-arrow" aria-hidden="true">
                            <ArrowRight size={17} />
                          </span>
                        </Link>
                      </div>
                    );
                  }

                  const isOpen = expandedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`lc-resource-row ${isOpen ? "is-open" : ""}`}
                      id={item.id}
                    >
                      <button
                        type="button"
                        className="lc-resource-trigger"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedId(isOpen ? "" : item.id)}
                      >
                        <div className="lc-res-main-cell">
                          <div className="lc-res-top-meta">
                            <span className={`lc-type-badge ${item.kind}`}>
                              {item.kind === "faq" && <HelpCircle size={12} aria-hidden="true" />}
                              {item.badgeLabel}
                            </span>
                            <span className="lc-res-topic">{item.topic}</span>
                          </div>
                          <div className="lc-res-title">{item.title}</div>
                          {!isOpen && (
                            <div className="lc-res-sub lc-res-sub-clamp">{item.subtitle}</div>
                          )}
                        </div>
                        <span className="lc-res-arrow" aria-hidden="true">
                          {isOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="lc-res-expanded">
                          <p>{item.body}</p>
                          {item.example && (
                            <p className="lc-res-example">{item.example}</p>
                          )}
                          {item.relatedGuideSlug && (
                            <div className="lc-res-expanded-link">
                              <Link
                                href={`/learn/${item.relatedGuideSlug}/`}
                                className="lc-inline-link"
                              >
                                Read the full guide <ArrowRight size={13} />
                              </Link>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Complete Website Directory */}
            <section className="lc-directory" aria-label="Every tool and page on SaaSTaxCalc">
              <div className="lc-directory-head">
                <h2>Every tool and page on SaaSTaxCalc</h2>
                <p>Jump straight to any calculator, workspace feature, or policy page.</p>
              </div>
              <div className="lc-directory-grid">
                {WEBSITE_DIRECTORY.map((col) => (
                  <div key={col.group} className="lc-directory-col">
                    <h3>{col.group}</h3>
                    <ul>
                      {col.links.map((item) => (
                        <li key={item.href}>
                          <Link href={item.href}>{item.label}</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          </section>
        </div>
      </div>
    </div>
  );
}
