"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Search,
  X,
} from "lucide-react";
import {
  getGuidesForDashboardView,
  GLOSSARY_TERMS,
  LEARNING_GUIDES,
  LearningDashboardView,
  LearningGuide,
  OPERATIONAL_FAQS,
} from "@/content/learningCenter";

interface EcmHelpLearningDrawerProps {
  open: boolean;
  activeView: LearningDashboardView;
  onClose: () => void;
  onNavigateView: (view: LearningDashboardView) => void;
  onOpenContact?: () => void;
}

type DrawerSection = "home" | "guides" | "faqs" | "glossary";

const POPULAR_TASKS: { label: string; guideSlug: string }[] = [
  { label: "Set up nexus states", guideSlug: "getting-started" },
  { label: "Collect an exemption certificate", guideSlug: "collecting-certificates" },
  { label: "Prepare an audit export", guideSlug: "audit-prep-and-exports" },
];

function getPublicLearnUrl(path: string): string {
  if (typeof window !== "undefined") {
    const isLocal =
      window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (isLocal && !/^app\./i.test(window.location.host)) {
      return path;
    }
  }
  return `https://saastaxcalc.com${path}`;
}

export function EcmHelpLearningDrawer({
  open,
  activeView,
  onClose,
  onNavigateView,
  onOpenContact,
}: EcmHelpLearningDrawerProps) {
  const [section, setSection] = useState<DrawerSection>("home");
  const [query, setQuery] = useState("");
  const [selectedGuide, setSelectedGuide] = useState<LearningGuide | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string>(OPERATIONAL_FAQS[0]?.id || "");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSelectedGuide(null);
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === "Escape") {
        if (selectedGuide) setSelectedGuide(null);
        else if (section !== "home") setSection("home");
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, selectedGuide, section, onClose]);

  const recommendedGuides = useMemo(
    () => getGuidesForDashboardView(activeView),
    [activeView]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGuides = useMemo(() => {
    if (!normalizedQuery) return LEARNING_GUIDES;
    return LEARNING_GUIDES.filter((g) => {
      const hay = `${g.title} ${g.shortTitle} ${g.category} ${g.summary} ${g.keySteps.join(" ")}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const filteredFaqs = useMemo(() => {
    if (!normalizedQuery) return OPERATIONAL_FAQS;
    return OPERATIONAL_FAQS.filter((f) => {
      const hay = `${f.question} ${f.answer} ${f.category}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const filteredTerms = useMemo(() => {
    if (!normalizedQuery) return GLOSSARY_TERMS;
    return GLOSSARY_TERMS.filter((t) => {
      const hay = `${t.term} ${t.shortTag} ${t.definition} ${t.example || ""}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  if (!open) return null;

  const openGuideBySlug = (slug: string) => {
    const found = LEARNING_GUIDES.find((g) => g.slug === slug);
    if (found) setSelectedGuide(found);
  };

  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 120,
        background: "rgba(9, 25, 58, 0.42)",
        backdropFilter: "blur(2px)",
        WebkitBackdropFilter: "blur(2px)",
        display: "flex",
        justifyContent: "flex-end",
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Help and Learning"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(430px, 100vw)",
          height: "100%",
          background: "#f8fafd",
          borderLeft: "1px solid #c4d3e6",
          boxShadow: "-10px 0 32px rgba(9, 25, 58, 0.24)",
          display: "flex",
          flexDirection: "column",
          color: "#0b2247",
        }}
      >
        {/* Deep Navy Top Header */}
        <div
          style={{
            padding: "18px 20px 16px",
            background: "linear-gradient(135deg, #0b2247 0%, #13356f 100%)",
            color: "#f8fafd",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <div style={{ fontSize: "21px", fontWeight: 800, lineHeight: 1.18, letterSpacing: "-0.01em" }}>
              Help &amp; Learning
            </div>
            <div style={{ fontSize: "13px", color: "#d5e3f7", marginTop: "4px" }}>
              Find answers and keep work moving
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Help and Learning"
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "6px",
              border: "none",
              background: "transparent",
              color: "#e6effb",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Search Bar */}
        {!selectedGuide && (
          <div style={{ padding: "14px 18px 10px", background: "#f8fafd" }}>
            <div style={{ position: "relative" }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#4a638a",
                  pointerEvents: "none",
                }}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a task, question, or tax term"
                aria-label="Search a task, question, or tax term"
                style={{
                  width: "100%",
                  height: "40px",
                  padding: "0 54px 0 36px",
                  borderRadius: "8px",
                  border: "1px solid #c4d3e6",
                  background: "#f4f7fc",
                  color: "#0b2247",
                  fontSize: "13.5px",
                  outline: "none",
                }}
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  style={{
                    position: "absolute",
                    right: "10px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: "none",
                    background: "transparent",
                    color: "#4a638a",
                    cursor: "pointer",
                    display: "inline-flex",
                    padding: "4px",
                  }}
                >
                  <X size={14} />
                </button>
              ) : (
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    right: "10px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    padding: "2px 7px",
                    borderRadius: "5px",
                    background: "#e6eef9",
                    border: "1px solid #cbd9ec",
                    color: "#2b446e",
                    fontSize: "11px",
                    fontWeight: 700,
                    pointerEvents: "none",
                  }}
                >
                  ⌘ K
                </span>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: selectedGuide ? "14px 18px 20px" : "6px 18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: "18px",
          }}
        >
          {selectedGuide ? (
            /* Guide Reader View */
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => setSelectedGuide(null)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "1px solid #c4d3e6",
                    background: "#f4f7fc",
                    color: "#0d2757",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <ArrowLeft size={13} /> Back
                </button>

                <a
                  href={getPublicLearnUrl(`/learn/${selectedGuide.slug}/`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#1246b5",
                    textDecoration: "none",
                  }}
                >
                  Open full guide <ExternalLink size={12} />
                </a>
              </div>

              <div
                style={{
                  padding: "14px",
                  borderRadius: "8px",
                  border: "1px solid #d5e1f0",
                  background: "#f4f7fc",
                }}
              >
                <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#3d5780", marginBottom: "4px" }}>
                  {selectedGuide.category} · {selectedGuide.readTime}
                </div>
                <h2 style={{ margin: "0 0 6px", fontSize: "16.5px", lineHeight: 1.28, color: "#0b2247" }}>
                  {selectedGuide.title}
                </h2>
                <p style={{ margin: "0 0 12px", fontSize: "12.8px", lineHeight: 1.5, color: "#31496e" }}>
                  {selectedGuide.summary}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    onNavigateView(selectedGuide.dashboardView);
                    onClose();
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 13px",
                    borderRadius: "6px",
                    border: "1px solid #0b2247",
                    background: "linear-gradient(180deg, #174696 0%, #0d2757 100%)",
                    color: "#f8fafd",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {selectedGuide.dashboardActionLabel} <ArrowRight size={13} />
                </button>
              </div>

              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid #c4d3e6",
                  background: "#eef4fc",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#0b2247", marginBottom: "6px" }}>
                  Key Steps
                </div>
                <ol
                  style={{
                    margin: 0,
                    paddingLeft: "17px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "5px",
                    fontSize: "12.5px",
                    lineHeight: 1.46,
                    color: "#1e3457",
                  }}
                >
                  {selectedGuide.keySteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>

              {selectedGuide.sections.map((sec) => (
                <div
                  key={sec.heading}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "8px",
                    border: "1px solid #d5e1f0",
                    background: "#f4f7fc",
                  }}
                >
                  <h3 style={{ margin: "0 0 6px", fontSize: "13.5px", fontWeight: 800, color: "#0b2247" }}>
                    {sec.heading}
                  </h3>
                  {sec.paragraphs.map((p) => (
                    <p
                      key={p}
                      style={{ margin: "0 0 7px", fontSize: "12.5px", lineHeight: 1.52, color: "#273e62" }}
                    >
                      {p}
                    </p>
                  ))}
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul
                      style={{
                        margin: "4px 0 0",
                        paddingLeft: "17px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        fontSize: "12px",
                        lineHeight: 1.48,
                        color: "#273e62",
                      }}
                    >
                      {sec.bullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          ) : normalizedQuery ? (
            /* Live Search Results across Guides, FAQs, and Glossary */
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {filteredGuides.length === 0 &&
              filteredFaqs.length === 0 &&
              filteredTerms.length === 0 ? (
                <div style={{ padding: "24px 8px", textAlign: "center", fontSize: "13px", color: "#4a638a" }}>
                  No results found for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <>
                  {filteredGuides.length > 0 && (
                    <div>
                      <div style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.06em", color: "#496085", marginBottom: "6px" }}>
                        GUIDES ({filteredGuides.length})
                      </div>
                      {filteredGuides.map((g) => (
                        <button
                          key={g.slug}
                          type="button"
                          onClick={() => setSelectedGuide(g)}
                          style={{
                            width: "100%",
                            padding: "11px 4px",
                            background: "transparent",
                            border: "none",
                            borderBottom: "1px solid #dbe5f2",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            textAlign: "left",
                            cursor: "pointer",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f3b96" }}>
                              {g.shortTitle}
                            </div>
                            <div style={{ fontSize: "12px", color: "#4a6085", marginTop: "2px" }}>
                              {g.category} · {g.readTime}
                            </div>
                          </div>
                          <ChevronRight size={16} color="#3a547c" style={{ flexShrink: 0 }} />
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredFaqs.length > 0 && (
                    <div>
                      <div style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.06em", color: "#496085", marginBottom: "6px" }}>
                        OPERATIONAL FAQS ({filteredFaqs.length})
                      </div>
                      {filteredFaqs.map((faq) => {
                        const isOpen = openFaqId === faq.id;
                        return (
                          <div key={faq.id} style={{ borderBottom: "1px solid #dbe5f2" }}>
                            <button
                              type="button"
                              onClick={() => setOpenFaqId(isOpen ? "" : faq.id)}
                              style={{
                                width: "100%",
                                padding: "11px 4px",
                                background: "transparent",
                                border: "none",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "10px",
                                textAlign: "left",
                                cursor: "pointer",
                              }}
                            >
                              <span style={{ fontSize: "13px", fontWeight: 700, color: "#0b2247" }}>
                                {faq.question}
                              </span>
                              {isOpen ? (
                                <ChevronUp size={15} color="#1246b5" style={{ flexShrink: 0 }} />
                              ) : (
                                <ChevronDown size={15} color="#4a6085" style={{ flexShrink: 0 }} />
                              )}
                            </button>
                            {isOpen && (
                              <p style={{ margin: "0 0 11px", fontSize: "12.5px", lineHeight: 1.5, color: "#2d4469" }}>
                                {faq.answer}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {filteredTerms.length > 0 && (
                    <div>
                      <div style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.06em", color: "#496085", marginBottom: "6px" }}>
                        TAX GLOSSARY ({filteredTerms.length})
                      </div>
                      {filteredTerms.map((term) => (
                        <div
                          key={term.id}
                          style={{ padding: "10px 4px", borderBottom: "1px solid #dbe5f2" }}
                        >
                          <div style={{ fontSize: "13px", fontWeight: 800, color: "#0b2247" }}>
                            {term.term}
                          </div>
                          <p style={{ margin: "3px 0 0", fontSize: "12.5px", lineHeight: 1.48, color: "#31496e" }}>
                            {term.definition}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : section === "home" ? (
            /* Exact Home View matching the uploaded design */
            <>
              {/* POPULAR TASKS */}
              <section aria-label="Popular tasks">
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    letterSpacing: "0.07em",
                    color: "#496085",
                    marginBottom: "4px",
                  }}
                >
                  POPULAR TASKS
                </div>
                <div>
                  {POPULAR_TASKS.map((task) => (
                    <button
                      key={task.label}
                      type="button"
                      onClick={() => openGuideBySlug(task.guideSlug)}
                      style={{
                        width: "100%",
                        minHeight: "44px",
                        padding: "10px 2px",
                        background: "transparent",
                        border: "none",
                        borderBottom: "1px solid #dbe5f2",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ fontSize: "14px", fontWeight: 700, color: "#0f3b96" }}>
                        {task.label}
                      </span>
                      <ChevronRight size={16} color="#3a547c" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              </section>

              {/* BROWSE THE KNOWLEDGE BASE */}
              <section aria-label="Browse the knowledge base">
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    letterSpacing: "0.07em",
                    color: "#496085",
                    marginBottom: "4px",
                  }}
                >
                  BROWSE THE KNOWLEDGE BASE
                </div>
                <div>
                  {[
                    {
                      id: "guides" as const,
                      title: "Product guides",
                      desc: "Step-by-step instructions for key tasks and features.",
                      count: LEARNING_GUIDES.length,
                    },
                    {
                      id: "faqs" as const,
                      title: "Operational FAQs",
                      desc: "Answers to common questions about setup and compliance.",
                      count: OPERATIONAL_FAQS.length,
                    },
                    {
                      id: "glossary" as const,
                      title: "Tax glossary",
                      desc: "Clear definitions for sales tax and exemption terms.",
                      count: GLOSSARY_TERMS.length,
                    },
                  ].map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setSection(row.id)}
                      style={{
                        width: "100%",
                        padding: "12px 2px",
                        background: "transparent",
                        border: "none",
                        borderBottom: "1px solid #dbe5f2",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "14.5px", fontWeight: 800, color: "#0b2247" }}>
                          {row.title}
                        </div>
                        <div style={{ fontSize: "12.5px", color: "#445c82", marginTop: "2px", lineHeight: 1.38 }}>
                          {row.desc}
                        </div>
                      </div>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                        <span
                          style={{
                            minWidth: "28px",
                            height: "22px",
                            padding: "0 8px",
                            borderRadius: "999px",
                            background: "#e4edf9",
                            color: "#0d2757",
                            fontSize: "12px",
                            fontWeight: 700,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {row.count}
                        </span>
                        <ChevronRight size={16} color="#3a547c" />
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* RECOMMENDED FOR YOU */}
              <section aria-label="Recommended for you">
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    letterSpacing: "0.07em",
                    color: "#496085",
                    marginBottom: "4px",
                  }}
                >
                  RECOMMENDED FOR YOU
                </div>
                <div>
                  {recommendedGuides.map((g) => (
                    <button
                      key={g.slug}
                      type="button"
                      onClick={() => setSelectedGuide(g)}
                      style={{
                        width: "100%",
                        padding: "11px 2px",
                        background: "transparent",
                        border: "none",
                        borderBottom: "1px solid #dbe5f2",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f3b96", lineHeight: 1.3 }}>
                          {g.shortTitle}
                        </div>
                        <div style={{ fontSize: "12px", color: "#4a6085", marginTop: "3px" }}>
                          {g.category} · {g.readTime}
                        </div>
                      </div>
                      <ChevronRight size={16} color="#3a547c" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              </section>
            </>
          ) : (
            /* Section Drill-Down View (Product Guides, Operational FAQs, or Tax Glossary) */
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <button
                  type="button"
                  onClick={() => setSection("home")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "1px solid #c4d3e6",
                    background: "#f4f7fc",
                    color: "#0d2757",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <ArrowLeft size={13} /> Back to Help &amp; Learning
                </button>
              </div>

              {section === "guides" && (
                <div>
                  <div style={{ fontSize: "15px", fontWeight: 800, color: "#0b2247", marginBottom: "6px" }}>
                    Product guides ({LEARNING_GUIDES.length})
                  </div>
                  {LEARNING_GUIDES.map((g) => (
                    <button
                      key={g.slug}
                      type="button"
                      onClick={() => setSelectedGuide(g)}
                      style={{
                        width: "100%",
                        padding: "12px 2px",
                        background: "transparent",
                        border: "none",
                        borderBottom: "1px solid #dbe5f2",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f3b96" }}>
                          {g.title}
                        </div>
                        <div style={{ fontSize: "12px", color: "#4a6085", marginTop: "3px" }}>
                          {g.category} · {g.readTime}
                        </div>
                      </div>
                      <ChevronRight size={16} color="#3a547c" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}

              {section === "faqs" && (
                <div>
                  <div style={{ fontSize: "15px", fontWeight: 800, color: "#0b2247", marginBottom: "6px" }}>
                    Operational FAQs ({OPERATIONAL_FAQS.length})
                  </div>
                  {OPERATIONAL_FAQS.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    return (
                      <div key={faq.id} style={{ borderBottom: "1px solid #dbe5f2" }}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? "" : faq.id)}
                          aria-expanded={isOpen}
                          style={{
                            width: "100%",
                            padding: "11px 2px",
                            background: "transparent",
                            border: "none",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            textAlign: "left",
                            cursor: "pointer",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#496085", marginBottom: "2px" }}>
                              {faq.category}
                            </div>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#0b2247", lineHeight: 1.36 }}>
                              {faq.question}
                            </div>
                          </div>
                          {isOpen ? (
                            <ChevronUp size={15} color="#1246b5" style={{ flexShrink: 0 }} />
                          ) : (
                            <ChevronDown size={15} color="#4a6085" style={{ flexShrink: 0 }} />
                          )}
                        </button>
                        {isOpen && (
                          <div style={{ paddingBottom: "12px" }}>
                            <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.52, color: "#2d4469" }}>
                              {faq.answer}
                            </p>
                            {faq.relatedGuideSlug && (
                              <button
                                type="button"
                                onClick={() => openGuideBySlug(faq.relatedGuideSlug!)}
                                style={{
                                  marginTop: "6px",
                                  padding: 0,
                                  border: "none",
                                  background: "transparent",
                                  color: "#0f3b96",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                Read related guide →
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {section === "glossary" && (
                <div>
                  <div style={{ fontSize: "15px", fontWeight: 800, color: "#0b2247", marginBottom: "6px" }}>
                    Tax glossary ({GLOSSARY_TERMS.length})
                  </div>
                  {GLOSSARY_TERMS.map((term) => (
                    <div
                      key={term.id}
                      style={{
                        padding: "11px 2px",
                        borderBottom: "1px solid #dbe5f2",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                        <strong style={{ fontSize: "13.5px", color: "#0b2247" }}>{term.term}</strong>
                        <span
                          style={{
                            fontSize: "10.5px",
                            fontWeight: 700,
                            color: "#1246b5",
                            background: "#e4edf9",
                            borderRadius: "999px",
                            padding: "1px 8px",
                            flexShrink: 0,
                          }}
                        >
                          {term.shortTag}
                        </span>
                      </div>
                      <p style={{ margin: "4px 0 0", fontSize: "12.5px", lineHeight: 1.5, color: "#2d4469" }}>
                        {term.definition}
                      </p>
                      {term.example && (
                        <p
                          style={{
                            margin: "5px 0 0",
                            paddingLeft: "8px",
                            borderLeft: "2px solid #9cb6d8",
                            fontSize: "11.8px",
                            lineHeight: 1.44,
                            color: "#435d84",
                          }}
                        >
                          {term.example}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned Footer Bar */}
        <div
          style={{
            padding: "13px 18px",
            background: "#f4f7fc",
            borderTop: "1px solid #d5e1f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          {onOpenContact ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenContact();
              }}
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#0f3b96",
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                textDecoration: "none",
              }}
            >
              Still need help? Contact support
            </button>
          ) : (
            <a
              href="mailto:support@saastaxcalc.com"
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#0f3b96",
                textDecoration: "none",
              }}
            >
              Still need help? Contact support
            </a>
          )}

          <a
            href={getPublicLearnUrl("/learn/")}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: "13px",
              fontWeight: 700,
              color: "#0f3b96",
              textDecoration: "none",
            }}
          >
            View all resources
          </a>
        </div>
      </aside>
    </div>
  );
}
