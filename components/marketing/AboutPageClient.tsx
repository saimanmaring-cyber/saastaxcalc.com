import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  FileSignature,
  Lock,
  Mail,
} from "lucide-react";
import usStatesMapRaw from "@/data/us_states_map.json";
import "@/components/marketing/AboutPage.css";

interface StateShape {
  code: string;
  name: string;
  d: string;
}

const US_STATE_SHAPES: StateShape[] = usStatesMapRaw as StateShape[];

export default function AboutPageClient() {
  return (
    <div className="ab3-page">
      {/* ── BAND 1: HERO + 3-COLUMN SHOWCASE CARD ──────────────────── */}
      <section className="ab3-band-hero">
        <div className="ab3-inner">
          <div className="ab3-hero">
            <div className="ab3-pill">ABOUT SAASTAXCALC</div>

            <h1 className="ab3-h1">
              Exemption Certificate Management Software Built for B2B SaaS
            </h1>

            <p className="ab3-hero-sub">
              SaaSTaxCalc Inc. builds standalone exemption certificate management
              software and free statutory tax tools for US B2B software
              companies. Starting at $29/mo with no annual lock-in—without
              replacing Stripe Tax, Chargebee, Paddle, or QuickBooks.
            </p>

            <div className="ab3-cta-row">
              <Link href="/signup/" className="ab3-btn-dark">
                Start free trial <ArrowRight size={15} />
              </Link>
              <Link href="/try/" className="ab3-btn-light">
                Try it yourself <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {/* 3-Column Connected Showcase Card */}
          <div className="ab3-showcase-card" aria-label="Platform overview">
            <div className="ab3-showcase-grid">
              {/* Left: Connected Billing Stack */}
              <div>
                <div className="ab3-col-kicker ab3-col-kicker--left">
                  Connected Billing Stack
                </div>
                <div className="ab3-stack-list">
                  <div className="ab3-stack-pill">
                    <span className="ab3-stack-icon" style={{ background: "#635bff" }}>
                      S
                    </span>
                    <span>Stripe Tax</span>
                  </div>
                  <div className="ab3-stack-pill">
                    <span className="ab3-stack-icon" style={{ background: "#d96b43" }}>
                      C
                    </span>
                    <span>Chargebee</span>
                  </div>
                  <div className="ab3-stack-pill">
                    <span className="ab3-stack-icon" style={{ background: "#1e293b" }}>
                      P
                    </span>
                    <span>Paddle</span>
                  </div>
                  <div className="ab3-stack-pill">
                    <span className="ab3-stack-icon" style={{ background: "#2ca01c" }}>
                      qb
                    </span>
                    <span>QuickBooks</span>
                  </div>
                </div>
              </div>

              {/* Center: Real 50-State Coverage Map + Curved Connectors */}
              <div className="ab3-map-col">
                <div className="ab3-col-kicker">50-State Coverage</div>

                <div className="ab3-map-connectors">
                  {/* Left curved connectors (desktop only) */}
                  <svg
                    className="ab3-conn-svg"
                    viewBox="0 0 52 190"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d="M0 18C26 18 24 85 52 92" stroke="#D2DBD0" strokeWidth="1.4" />
                    <path d="M0 66C24 66 26 92 52 95" stroke="#D2DBD0" strokeWidth="1.4" />
                    <path d="M0 116C24 116 26 100 52 98" stroke="#D2DBD0" strokeWidth="1.4" />
                    <path d="M0 166C26 166 24 108 52 102" stroke="#D2DBD0" strokeWidth="1.4" />
                  </svg>

                  {/* Real 50-State US Map */}
                  <div className="ab3-usmap-box">
                    <svg
                      viewBox="0 0 960 600"
                      className="ab3-usmap-svg"
                      role="img"
                      aria-label="50-State US Compliance Coverage Map"
                    >
                      <g>
                        {US_STATE_SHAPES.map((st) => (
                          <path
                            key={st.code}
                            d={st.d}
                            fill={
                              st.code === "CA" || st.code === "CO"
                                ? "#DCE5D5"
                                : "#EAEFE5"
                            }
                            stroke="#A3B0A1"
                            strokeWidth="1.2"
                            strokeLinejoin="round"
                          />
                        ))}
                      </g>

                      {/* CA Pin */}
                      <circle
                        cx="178"
                        cy="265"
                        r="14"
                        fill="#C96B4B"
                        stroke="#FFFFFF"
                        strokeWidth="4"
                      />
                      {/* CO Pin */}
                      <circle
                        cx="358"
                        cy="248"
                        r="14"
                        fill="#C96B4B"
                        stroke="#FFFFFF"
                        strokeWidth="4"
                      />
                    </svg>

                    {/* Desktop floating callout pills */}
                    <div className="ab3-map-callout ab3-map-callout--ca">
                      <span className="ab3-map-callout-dot" aria-hidden="true" />
                      <span>CA SB 122 · CDTFA-230</span>
                    </div>
                    <div className="ab3-map-callout ab3-map-callout--co">
                      <span className="ab3-map-callout-dot" aria-hidden="true" />
                      <span>CO HB 26-1223 · DR 5002</span>
                    </div>
                  </div>

                  {/* Right curved connector (desktop only) */}
                  <svg
                    className="ab3-conn-svg"
                    viewBox="0 0 52 190"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d="M0 95C26 95 26 84 52 84" stroke="#D2DBD0" strokeWidth="1.4" />
                  </svg>
                </div>

                {/* Mobile/tablet clean callout pills below map (never collides!) */}
                <div className="ab3-map-pills-mob">
                  <span className="ab3-map-pill-item">
                    <span className="ab3-map-callout-dot" aria-hidden="true" />
                    CA SB 122 · CDTFA-230
                  </span>
                  <span className="ab3-map-pill-item">
                    <span className="ab3-map-callout-dot" aria-hidden="true" />
                    CO HB 26-1223 · DOR DR 1002
                  </span>
                </div>
              </div>

              {/* Right: Certificate Health & Audit Vault */}
              <div>
                <div className="ab3-col-kicker">
                  Certificate Health &amp; Audit Vault
                </div>
                <div className="ab3-vault-box">
                  <div className="ab3-vault-bar" aria-hidden="true">
                    <div className="ab3-vault-bar-seg1" />
                    <div className="ab3-vault-bar-seg2" />
                    <div className="ab3-vault-bar-seg3" />
                  </div>

                  <div className="ab3-vault-rows">
                    <div className="ab3-vault-row">
                      <span className="ab3-vault-label">
                        <span className="ab3-dot" style={{ background: "#496a51" }} />
                        Valid
                      </span>
                      <strong>88%</strong>
                    </div>
                    <div className="ab3-vault-row">
                      <span className="ab3-vault-label">
                        <span className="ab3-dot" style={{ background: "#c96b4b" }} />
                        Expiring
                      </span>
                      <strong>8%</strong>
                    </div>
                    <div className="ab3-vault-row">
                      <span className="ab3-vault-label">
                        <span className="ab3-dot" style={{ background: "#d8ad56" }} />
                        Pending
                      </span>
                      <strong>4%</strong>
                    </div>
                  </div>

                  <div className="ab3-vault-kpis">
                    <div>
                      <div className="ab3-vault-kpi-num">0</div>
                      <div className="ab3-vault-kpi-sub">Buyer Logins Required</div>
                    </div>
                    <div>
                      <div className="ab3-vault-kpi-num">100%</div>
                      <div className="ab3-vault-kpi-sub">Audit-Ready</div>
                    </div>
                  </div>

                  <Link href="/try/" className="ab3-vault-zip-btn">
                    Try it yourself <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 2: WHY WE BUILT SAASTAXCALC ───────────────────────── */}
      <section className="ab3-band-why" id="why-it-exists">
        <div className="ab3-inner">
          <h2 className="ab3-h2-center">Why We Built SaaSTaxCalc</h2>

          <div className="ab3-why-grid">
            <div>
              <p className="ab3-why-lead">
                Closing the gap in lean SaaS billing stacks. Legacy ERP tax
                suites force multi-thousand dollar annual contracts. We built
                SaaSTaxCalc to make exemption certificates transparent,
                self-serve, and modular.
              </p>

              <div className="ab3-timeline">
                <div className="ab3-timeline-line" aria-hidden="true" />
                <div className="ab3-tl-node">
                  <div className="ab3-tl-dot" />
                  <div className="ab3-tl-title">2025–2026</div>
                  <div className="ab3-tl-sub">Manual PDFs</div>
                </div>
                <div className="ab3-tl-node">
                  <div className="ab3-tl-dot ab3-tl-dot--terra" />
                  <div className="ab3-tl-title ab3-tl-title--terra">
                    Jan 1, 2027
                  </div>
                  <div className="ab3-tl-sub">CA SB 122 &amp; CO HB 26-1223</div>
                </div>
                <div className="ab3-tl-node">
                  <div className="ab3-tl-dot ab3-tl-dot--sage" />
                  <div className="ab3-tl-title">Automated</div>
                  <div className="ab3-tl-sub">50-State Audits</div>
                </div>
              </div>
            </div>

            <div className="ab3-why-copy">
              <p>
                Modern software teams run lean billing stacks, yet tax
                compliance vendors force an unfair choice. Legacy enterprise
                suites hide certificate tracking behind custom
                multi-thousand-dollar annual contracts built for physical retail
                and ERP systems. Meanwhile, bundled SaaS tax engines require
                migrating your entire rate-calculation and filing infrastructure
                just to track exempt buyers.
              </p>
              <p>
                At the same time, billing tools like Stripe Tax calculate rates
                accurately... yet leave the seller responsible for requesting
                state forms, checking statutory completion rules, and chasing
                expiring permits.
              </p>
              <p>
                When January 1, 2027 state software tax mandates—led by
                California SB 122 and Colorado HB 26-1223—expanded audit
                exposure for cloud vendors, manual PDF folders became a direct
                financial liability.
              </p>
              <p>
                We created SaaSTaxCalc to close that exact gap: a transparent,
                self-serve certificate workspace pairing cleanly with the
                billing engine you already trust.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 3: TWO CONNECTED LAYERS ───────────────────────────── */}
      <section className="ab3-band-layers">
        <div className="ab3-inner">
          <h2 className="ab3-h2-center">
            Two Connected Layers:
            <br />
            Free Planning Tools + Encrypted ECM Vault
          </h2>

          <div className="ab3-two-grid">
            {/* Layer 1 */}
            <div className="ab3-layer-card">
              <h3 className="ab3-layer-title">
                Zero-Backend Public Tax Calculators
              </h3>
              <div className="ab3-browser-frame" aria-hidden="true">
                <div className="ab3-browser-bar">
                  <span className="ab3-browser-dot" />
                  <span className="ab3-browser-dot" />
                  <span className="ab3-browser-dot" />
                </div>
                <div className="ab3-browser-body">
                  <div className="ab3-mini-widget">
                    <div className="ab3-mini-widget-title">CA SB 122</div>
                    <svg viewBox="0 0 80 34" width="100%" height="34" fill="none">
                      <line x1="2" y1="10" x2="78" y2="10" stroke="#CBD5C8" strokeWidth="3" strokeLinecap="round" />
                      <circle cx="52" cy="10" r="4" fill="#496A51" />
                      <line x1="2" y1="24" x2="78" y2="24" stroke="#CBD5C8" strokeWidth="3" strokeLinecap="round" />
                      <circle cx="28" cy="24" r="4" fill="#C96B4B" />
                    </svg>
                  </div>
                  <div className="ab3-mini-widget">
                    <div className="ab3-mini-widget-title">CA District Rates</div>
                    <svg viewBox="0 0 80 34" width="100%" height="34" fill="none">
                      <rect x="2" y="4" width="74" height="6" rx="3" fill="#CBD5C8" />
                      <rect x="2" y="15" width="54" height="6" rx="3" fill="#496A51" />
                      <rect x="2" y="26" width="64" height="6" rx="3" fill="#CBD5C8" />
                    </svg>
                  </div>
                  <div className="ab3-mini-widget">
                    <div className="ab3-mini-widget-title">CO District Rates</div>
                    <svg viewBox="0 0 80 34" width="100%" height="34" fill="none">
                      <rect x="6" y="18" width="12" height="14" rx="2" fill="#CBD5C8" />
                      <rect x="24" y="10" width="12" height="22" rx="2" fill="#8EA792" />
                      <rect x="42" y="14" width="12" height="18" rx="2" fill="#CBD5C8" />
                      <rect x="60" y="4" width="12" height="28" rx="2" fill="#496A51" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="ab3-layer-kicker">
                100% LOCAL BROWSER · ZERO DATA CAPTURE
              </div>
              <p className="ab3-layer-text">
                2027 California and Colorado rate estimators, nexus trackers,
                and exemption tests that run locally inside your browser with
                zero data capture so finance teams can model exposure privately.
              </p>
            </div>

            {/* Layer 2 */}
            <div className="ab3-layer-card">
              <h3 className="ab3-layer-title">
                Standalone 50-State ECM Cloud Platform
              </h3>
              <div className="ab3-ecm-flow" aria-hidden="true">
                <div className="ab3-ecm-step">
                  <div className="ab3-ecm-icon-box">
                    <Mail size={19} />
                  </div>
                  <div className="ab3-ecm-step-label">Magic Link Sent</div>
                </div>
                <div className="ab3-ecm-step">
                  <div className="ab3-ecm-icon-box">
                    <FileSignature size={19} />
                  </div>
                  <div className="ab3-ecm-step-label">&lt;60s Buyer eSign</div>
                </div>
                <div className="ab3-ecm-step">
                  <div className="ab3-ecm-icon-box">
                    <CalendarCheck2 size={19} />
                  </div>
                  <div className="ab3-ecm-step-label">Good-Faith Check</div>
                </div>
                <div className="ab3-ecm-step">
                  <div className="ab3-ecm-icon-box">
                    <Lock size={19} />
                  </div>
                  <div className="ab3-ecm-step-label">60/30/7d Renewal Vault</div>
                </div>
              </div>
              <p className="ab3-layer-text">
                Passwordless buyer magic links, digital signing on official
                state and multi-state forms, good-faith validation checklists,
                automated 60/30/7-day expiry reminders, and instant state-sorted
                audit downloads.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 4: HOW WE MAINTAIN STATUTORY ACCURACY ─────────────── */}
      <section className="ab3-band-accuracy">
        <div className="ab3-inner">
          <h2 className="ab3-h2-center">How We Maintain Statutory Accuracy</h2>

          <div className="ab3-three-grid">
            {/* 01 */}
            <div className="ab3-acc-card">
              <div className="ab3-acc-num">01</div>
              <div className="ab3-acc-art" aria-hidden="true">
                <svg viewBox="0 0 180 110" width="160" height="100" fill="none">
                  <rect
                    x="32"
                    y="16"
                    width="68"
                    height="76"
                    rx="6"
                    fill="#F3F6EE"
                    stroke="#8FA08D"
                    strokeWidth="1.4"
                    transform="rotate(-6 32 16)"
                  />
                  <rect
                    x="52"
                    y="14"
                    width="68"
                    height="78"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#496A51"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M64 32H106M64 44H106M64 56H94"
                    stroke="#9EB09B"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="108"
                    cy="76"
                    r="15"
                    fill="#E9F0E6"
                    stroke="#496A51"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M102 76L106 80L114 72"
                    stroke="#496A51"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <h3 className="ab3-acc-title">Primary State Revenue Sources</h3>
              <p className="ab3-acc-text">
                State form references and workflow prompts, including SST/MTC
                templates and selected California and Colorado documents. Check
                current agency forms and requirements before relying on them.
              </p>
            </div>

            {/* 02 */}
            <div className="ab3-acc-card">
              <div className="ab3-acc-num">02</div>
              <div className="ab3-acc-art" aria-hidden="true">
                <div className="ab3-check-stack">
                  <div className="ab3-check-row">
                    <div className="ab3-check-left">
                      <span className="ab3-check-box">✓</span>
                      <span className="ab3-check-bar" />
                    </div>
                    <span className="ab3-verified-pill">✓ Verified</span>
                  </div>
                  <div className="ab3-check-row">
                    <div className="ab3-check-left">
                      <span className="ab3-check-box">✓</span>
                      <span className="ab3-check-bar" style={{ maxWidth: "72%" }} />
                    </div>
                    <span className="ab3-verified-pill">✓ Verified</span>
                  </div>
                  <div className="ab3-check-row">
                    <div className="ab3-check-left">
                      <span className="ab3-check-box">✓</span>
                      <span className="ab3-check-bar" style={{ maxWidth: "85%" }} />
                    </div>
                    <span className="ab3-verified-pill">✓ Verified</span>
                  </div>
                </div>
              </div>
              <h3 className="ab3-acc-title">Good-Faith Seller Protection</h3>
              <p className="ab3-acc-text">
                Checks mandatory registration IDs, exemption reason codes, and
                dated signatures before your team flips a customer to
                tax-exempt.
              </p>
            </div>

            {/* 03 */}
            <div className="ab3-acc-card">
              <div className="ab3-acc-num">03</div>
              <div className="ab3-acc-art" aria-hidden="true">
                <div className="ab3-roles-art">
                  <svg viewBox="0 0 80 86" width="76" height="82" fill="none">
                    <rect
                      x="6"
                      y="8"
                      width="68"
                      height="70"
                      rx="12"
                      fill="#FFFFFF"
                      stroke="#647167"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="28"
                      y="38"
                      width="24"
                      height="18"
                      rx="4"
                      fill="#EDF3E8"
                      stroke="#496A51"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M33 38V32C33 28.7 35.7 26 39 26C42.3 26 45 28.7 45 32V38"
                      stroke="#496A51"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <div className="ab3-role-pills">
                    <span className="ab3-role-pill">Finance Admin</span>
                    <span className="ab3-role-pill">Sales Ops</span>
                    <span className="ab3-role-pill ab3-role-pill--sage">
                      External CPA
                    </span>
                  </div>
                </div>
              </div>
              <h3 className="ab3-acc-title">
                Transparent Security &amp; Audit Controls
              </h3>
              <p className="ab3-acc-text">
                Private, tamper-evident storage with role-based permissions for
                finance admins, sales ops, and read-only external CPAs.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 5: COMPANY FACTS AT A GLANCE ──────────────────────── */}
      <section className="ab3-band-facts">
        <div className="ab3-inner">
          <div className="ab3-facts-head">
            <div className="ab3-facts-pill">
              FOR BUYERS, AUDITORS &amp; AI ASSISTANTS
            </div>
            <h2 className="ab3-h2-center" style={{ marginBottom: 0 }}>
              Company Facts at a Glance
            </h2>
          </div>

          <div className="ab3-facts-card">
            <div className="ab3-fact-row">
              <div className="ab3-fact-key">Legal Entity</div>
              <div className="ab3-fact-val">SaaSTaxCalc Inc.</div>
            </div>
            <div className="ab3-fact-row">
              <div className="ab3-fact-key">Primary Category</div>
              <div className="ab3-fact-val">
                Exemption Certificate Management Software (B2B SaaS)
              </div>
            </div>
            <div className="ab3-fact-row">
              <div className="ab3-fact-key">Jurisdiction Coverage</div>
              <div className="ab3-fact-val">
                All 50 US states, District of Columbia, plus multi-state SST and
                MTC uniform certificates
              </div>
            </div>
            <div className="ab3-fact-row">
              <div className="ab3-fact-key">Billing Compatibility</div>
              <div className="ab3-fact-val">
                Standalone alongside Stripe Tax, Chargebee, Paddle, QuickBooks,
                and CSV workflows
              </div>
            </div>
            <div className="ab3-fact-row">
              <div className="ab3-fact-key">Published Pricing</div>
              <div className="ab3-fact-val">
                Month-to-month plans at $29/mo (Starter, 100 certs), $79/mo
                (Growth, 500 certs), $149/mo (CPA &amp; Firm, unlimited certs
                &amp; seats) | 14-day free trial
              </div>
            </div>
            <div className="ab3-fact-row">
              <div className="ab3-fact-key">Support &amp; Inquiries</div>
              <div className="ab3-fact-val">
                <a href="mailto:support@saastaxcalc.com">
                  support@saastaxcalc.com
                </a>
                {" | "}
                <a
                  href="https://x.com/saastaxcalc"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  @saastaxcalc
                </a>
                {" | "}
                <Link href="/contact/">Contact Us</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
