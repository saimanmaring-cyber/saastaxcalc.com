"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import usStatesMapRaw from "@/data/us_states_map.json";
import { EcmWaitlistModal } from "@/components/ecm/EcmWaitlistModal";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Calculator,
  Check,
  DollarSign,
  Download,
  FileCheck2,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  MailCheck,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import "@/components/marketing/ReadinessCheck.css";

interface UsStateShape {
  code: string;
  d: string;
}
const US_SHAPES = usStatesMapRaw as UsStateShape[];
const CA_PATH = US_SHAPES.find((s) => s.code === "CA")?.d || "";
const CO_PATH = US_SHAPES.find((s) => s.code === "CO")?.d || "";
const US_CONTIGUOUS_SHAPES = US_SHAPES.filter((s) => s.code !== "AK" && s.code !== "HI");

function AssessmentCardIcon({ stepKey, value }: { stepKey: string; value: string }) {
  if (stepKey === "statesFocus") {
    if (value === "both") {
      return (
        <div className="rc-stack-map-pair" aria-hidden="true">
          <svg viewBox="10.5 152.0 160.3 263.1" className="rc-stack-svg-ca">
            <path d={CA_PATH} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <svg viewBox="256.6 229.2 146.7 119.5" className="rc-stack-svg-co">
            <path d={CO_PATH} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      );
    }
    if (value === "ca") {
      return (
        <svg viewBox="10.5 152.0 160.3 263.1" className="rc-stack-svg-ca" aria-hidden="true">
          <path d={CA_PATH} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    }
    if (value === "co") {
      return (
        <svg viewBox="256.6 229.2 146.7 119.5" className="rc-stack-svg-co" aria-hidden="true">
          <path d={CO_PATH} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    }
    return (
      <svg viewBox="20 12 940 570" className="rc-stack-svg-us" aria-hidden="true">
        {US_CONTIGUOUS_SHAPES.map((st) => (
          <path
            key={st.code}
            d={st.d}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    );
  }

  const iconProps = { size: 20, strokeWidth: 1.8 };
  if (stepKey === "caRevenue" || stepKey === "coRevenue") {
    if (value === "over_5m" || value === "over_100k") return <TrendingUp {...iconProps} />;
    if (value === "over_500k") return <Building2 {...iconProps} />;
    if (value === "none") return <Globe {...iconProps} />;
    return <DollarSign {...iconProps} />;
  }
  if (stepKey === "customerMix") {
    if (value === "b2b_only") return <Building2 {...iconProps} />;
    if (value === "mixed") return <Layers {...iconProps} />;
    return <Users {...iconProps} />;
  }
  if (stepKey === "contractType") {
    if (value === "negotiated_msa") return <FileText {...iconProps} />;
    if (value === "reseller_channel") return <Briefcase {...iconProps} />;
    return <Globe {...iconProps} />;
  }
  if (value === "automated") return <ShieldCheck {...iconProps} />;
  if (value === "scattered") return <FolderOpen {...iconProps} />;
  return <FileCheck2 {...iconProps} />;
}

interface PainSolutionItem {
  id: string;
  painLabel: string;
  howWeSolve: string;
  featureTag: string;
}

interface ReadinessResult {
  score: number;
  riskLevel: "Low Risk" | "Moderate Risk" | "High Audit Exposure";
  pillars: {
    nexus: number;
    exemption: number;
    audit: number;
  };
  caStatus: string;
  coStatus: string;
  headline: string;
  findings: string[];
  actionSteps: string[];
  painSolutions: PainSolutionItem[];
  recommendedPlan: "starter" | "growth" | "firm";
}

interface AnswerState {
  statesFocus: "ca" | "co" | "both" | "unsure";
  caRevenue: "under_100k" | "100k_500k" | "over_500k" | "over_5m";
  coRevenue: "none" | "under_100k" | "over_100k";
  customerMix: "b2b_only" | "mixed" | "b2c";
  contractType: "clickwrap" | "negotiated_msa" | "reseller_channel";
  certStatus: "none" | "scattered" | "automated";
  painPoints: string[];
}

interface StepOption {
  value: string;
  title: string;
  sub: string;
}

interface QuestionStep {
  key: Exclude<keyof AnswerState, "painPoints">;
  question: string;
  hint: string;
  options: StepOption[];
}

const QUESTION_STEPS: QuestionStep[] = [
  {
    key: "statesFocus",
    question: "Where do your SaaS customers operate?",
    hint: "California SB 122 and Colorado HB 26-1223 both start January 1, 2027.",
    options: [
      { value: "both", title: "California & Colorado", sub: "Active customers in both states" },
      { value: "ca", title: "California Only", sub: "SB 122 ($500K nexus / $5M direct-pay, as of Dec 2026)" },
      { value: "co", title: "Colorado Only", sub: "HB 26-1223 ($100K nexus as of Dec 2026 / negotiated MSA)" },
      { value: "unsure", title: "Nationwide / Multiple States", sub: "Selling across all 50 US states" },
    ],
  },
  {
    key: "caRevenue",
    question: "What is your annual California SaaS revenue?",
    hint: "Look at trailing 12-month sales billed to California addresses.",
    options: [
      { value: "under_100k", title: "Under $100K", sub: "Well below California's $500K threshold" },
      { value: "100k_500k", title: "$100K – $500K", sub: "Monitoring zone before nexus triggers" },
      { value: "over_500k", title: "$500K – $5M", sub: "California economic nexus triggered" },
      { value: "over_5m", title: "Over $5M to a Single Buyer", sub: "Eligible for SB 122 Direct-Pay shift" },
    ],
  },
  {
    key: "coRevenue",
    question: "What are your annual Colorado sales?",
    hint: "Colorado triggers economic nexus at $100,000 in annual retail sales.",
    options: [
      { value: "none", title: "No Colorado Customers Yet", sub: "Zero Colorado revenue today" },
      { value: "under_100k", title: "Under $100K", sub: "Below Colorado's $100K nexus threshold" },
      { value: "over_100k", title: "Over $100K", sub: "Colorado state & home-rule nexus active" },
    ],
  },
  {
    key: "customerMix",
    question: "Who buys your software?",
    hint: "B2B buyers often qualify for resale, nonprofit, or enterprise exemptions.",
    options: [
      { value: "b2b_only", title: "Mostly B2B / Enterprise", sub: "Companies, resellers, nonprofits, or gov" },
      { value: "mixed", title: "Both B2B & B2C", sub: "Business accounts and individual users" },
      { value: "b2c", title: "Mostly B2C", sub: "Individual self-serve subscribers" },
    ],
  },
  {
    key: "contractType",
    question: "How do customers sign up?",
    hint: "Signed written contracts qualify for Colorado's negotiated license exemption.",
    options: [
      { value: "clickwrap", title: "Online Checkout / Clickwrap ToS", sub: "Self-serve subscriptions & standard terms" },
      { value: "negotiated_msa", title: "Signed Enterprise MSAs", sub: "Individually negotiated written agreements" },
      { value: "reseller_channel", title: "Resellers or MSPs", sub: "Channel partners reselling licenses" },
    ],
  },
  {
    key: "certStatus",
    question: "How do you track exemption certificates today?",
    hint: "State auditors require a signed state PDF on file, not an exempt toggle in your billing tool.",
    options: [
      { value: "none", title: "Not Collecting Yet", sub: "No signed PDFs stored for exempt buyers" },
      { value: "scattered", title: "Folders & Email Threads", sub: "Manual PDFs in Drive or inbox, no expiry alerts" },
      { value: "automated", title: "Dedicated Certificate Hub", sub: "Centralized tracking with renewal reminders" },
    ],
  },
];

const PAIN_POINT_OPTIONS: StepOption[] = [
  {
    value: "chasing_buyers",
    title: "Chasing customers over email for signed forms",
    sub: "Buyers ignore requests or hate creating portal logins",
  },
  {
    value: "avalara_cost",
    title: "Paying $8K–$15K/yr to legacy vendors like Avalara",
    sub: "Steep renewal hikes for mostly exempt B2B customers",
  },
  {
    value: "scattered_pdfs",
    title: "Scattered PDFs & missed certificate expirations",
    sub: "No alerts when CA, FL, or WA certificates expire",
  },
  {
    value: "new_2027_laws",
    title: "Preparing for 2027 CA SB 122 & CO HB 26-1223",
    sub: "$5M Direct-Pay permits & Colorado negotiated MSAs",
  },
  {
    value: "audit_scramble",
    title: "Scrambling to pull PDFs & Tax IDs for audits",
    sub: "Spending days digging through folders & inboxes",
  },
];

const ROAD_WAYPOINTS = [
  { x: 24, y: 44, chip: "01" },
  { x: 86, y: 22, chip: "02" },
  { x: 152, y: 46, chip: "03" },
  { x: 218, y: 22, chip: "04" },
  { x: 284, y: 46, chip: "05" },
  { x: 350, y: 22, chip: "06" },
  { x: 416, y: 46, chip: "07" },
  { x: 482, y: 24, chip: "08" },
  { x: 544, y: 34, chip: "★" },
];

const ROAD_PATH_D =
  "M 24 44 C 52 44, 60 22, 86 22 C 114 22, 126 46, 152 46 C 180 46, 192 22, 218 22 C 246 22, 258 46, 284 46 C 312 46, 324 22, 350 22 C 378 22, 390 46, 416 46 C 444 46, 456 24, 482 24 C 508 24, 522 34, 544 34";

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function SilverSuvTopDown() {
  return (
    <g>
      <ellipse cx="2.5" cy="3.5" rx="16" ry="27" fill="rgba(15, 27, 36, 0.22)" />
      <rect x="-13" y="-14" width="2.6" height="7.5" rx="1" fill="#1e293b" />
      <rect x="10.4" y="-14" width="2.6" height="7.5" rx="1" fill="#1e293b" />
      <rect x="-13" y="7" width="2.6" height="7.5" rx="1" fill="#1e293b" />
      <rect x="10.4" y="7" width="2.6" height="7.5" rx="1" fill="#1e293b" />
      <path
        d="M -9 -20 C -11 -18.5 -11.5 -13 -11.5 -6.5 L -11.5 11.5 C -11.5 17 -10 20.5 -7.5 21.5 L 7.5 21.5 C 10 20.5 11.5 17 11.5 11.5 L 11.5 -6.5 C 11.5 -13 11 -18.5 9 -20 C 5 -22.2 -5 -22.2 -9 -20 Z"
        fill="url(#rcSuvBody)"
        stroke="#64748b"
        strokeWidth="0.9"
      />
      <ellipse cx="0" cy="-13" rx="4.8" ry="4.8" fill="rgba(255,255,255,0.35)" />
      <path
        d="M -8.5 -7 Q 0 -9.5 8.5 -7 L 7.5 -1 Q 0 -2.6 -7.5 -1 Z"
        fill="url(#rcSuvGlass)"
        stroke="#334155"
        strokeWidth="0.5"
      />
      <rect x="-7.8" y="-0.8" width="15.6" height="15" rx="2.6" fill="url(#rcSuvRoof)" stroke="#94a3b8" strokeWidth="0.6" />
      <rect x="-5.8" y="0.8" width="11.6" height="10" rx="1.6" fill="#1e293b" />
      <path d="M -7 15 L 7 15 L 7.8 18.8 L -7.8 18.8 Z" fill="#1e293b" />
      <path d="M -9.2 -19.8 Q -7 -21 -4.8 -20.2" stroke="#fef9c3" strokeWidth="1.9" strokeLinecap="round" fill="none" />
      <path d="M 4.8 -20.2 Q 7 -21 9.2 -19.8" stroke="#fef9c3" strokeWidth="1.9" strokeLinecap="round" fill="none" />
      <path d="M -9.2 19.6 L -5.6 20.2" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M 5.6 20.2 L 9.2 19.6" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

function useRoadCarAnimation(
  pathRef: React.RefObject<SVGPathElement | null>,
  activeIdx: number
) {
  const currentLenRef = useRef<number>(0);
  const initializedRef = useRef<boolean>(false);
  const clampedIdx = Math.max(0, Math.min(ROAD_WAYPOINTS.length - 1, activeIdx));

  const [pose, setPose] = useState<{ x: number; y: number; angle: number }>(() => ({
    x: ROAD_WAYPOINTS[0].x,
    y: ROAD_WAYPOINTS[0].y,
    angle: 90,
  }));
  const [metrics, setMetrics] = useState<{ totalLen: number; drawnLen: number }>({
    totalLen: 560,
    drawnLen: 0,
  });

  useEffect(() => {
    const pathEl = pathRef.current;
    if (!pathEl) return;

    const totalLen = pathEl.getTotalLength();
    const target = ROAD_WAYPOINTS[clampedIdx];
    let bestLen = 0;
    let bestDist = Infinity;
    const samples = 240;

    for (let i = 0; i <= samples; i++) {
      const l = (i / samples) * totalLen;
      const pt = pathEl.getPointAtLength(l);
      const d = (pt.x - target.x) ** 2 + (pt.y - target.y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestLen = l;
      }
    }

    const computePose = (len: number) => {
      const clamped = Math.max(0, Math.min(totalLen, len));
      const pt = pathEl.getPointAtLength(clamped);
      const ahead = pathEl.getPointAtLength(Math.min(totalLen, clamped + 3));
      const behind = pathEl.getPointAtLength(Math.max(0, clamped - 3));
      const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI + 90;
      return { x: pt.x, y: pt.y, angle };
    };

    if (!initializedRef.current) {
      initializedRef.current = true;
      currentLenRef.current = bestLen;
      setPose(computePose(bestLen));
      setMetrics({ totalLen, drawnLen: bestLen });
      return;
    }

    const startLen = currentLenRef.current;
    if (Math.abs(bestLen - startLen) < 1) {
      setPose(computePose(bestLen));
      setMetrics({ totalLen, drawnLen: bestLen });
      return;
    }

    let rafId = 0;
    const duration = 680;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const lenNow = startLen + (bestLen - startLen) * easeInOutCubic(progress);
      currentLenRef.current = lenNow;
      setPose(computePose(lenNow));
      setMetrics({ totalLen, drawnLen: lenNow });
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clampedIdx, pathRef]);

  return { pose, metrics };
}

export default function ReadinessCheckClient() {
  // 0..5 = 6 single-select questions, 6 = pain points (multi-select), 7 = contact details, 8 = live report
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<AnswerState>({
    statesFocus: "both",
    caRevenue: "100k_500k",
    coRevenue: "under_100k",
    customerMix: "b2b_only",
    contractType: "clickwrap",
    certStatus: "scattered",
    painPoints: ["chasing_buyers", "new_2027_laws"],
  });

  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingAuditPdf, setDownloadingAuditPdf] = useState(false);
  const [downloadingPlaybookPdf, setDownloadingPlaybookPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [result, setResult] = useState<ReadinessResult | null>(null);
  const [waitlistPlan, setWaitlistPlan] = useState<"starter" | "growth" | "firm" | null>(null);
  const [animProgress, setAnimProgress] = useState<number>(0);

  const roadPathRef = useRef<SVGPathElement | null>(null);
  const reportTopRef = useRef<HTMLDivElement | null>(null);
  const roadRoute = useRoadCarAnimation(roadPathRef, stepIdx);

  useEffect(() => {
    if (stepIdx !== 8 || !result) return;
    reportTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    let rafId = 0;
    const duration = 950;
    const start = performance.now();
    const tick = (now: number) => {
      const raw = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - raw, 3);
      setAnimProgress(eased);
      if (raw < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [stepIdx, result]);

  function handleSelectOption(key: Exclude<keyof AnswerState, "painPoints">, value: string) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  }

  function togglePainPoint(val: string) {
    setAnswers((prev) => {
      const exists = prev.painPoints.includes(val);
      return {
        ...prev,
        painPoints: exists
          ? prev.painPoints.filter((p) => p !== val)
          : [...prev.painPoints, val],
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/readiness-check/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          fullName,
          companyName,
          marketingOptIn,
          answers,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Please enter a valid work email address.");
        return;
      }
      setAnimProgress(0);
      setEmailSent(Boolean(json.emailSent));
      setResult(json.result as ReadinessResult);
      setStepIdx(8);
    } catch {
      setErrorMsg("Unable to generate your report right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadAuditPdf() {
    if (!result || downloadingAuditPdf) return;
    setDownloadingAuditPdf(true);
    try {
      const { generateAuditReportPdf } = await import("@/lib/tax/readinessPdfGenerator");
      const bytes = await generateAuditReportPdf({
        fullName,
        companyName,
        email,
        answers,
        result,
        downloadDate: new Date(),
      });
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = (companyName || fullName || "SaaSTaxCalc").replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 28);
      a.href = url;
      a.download = `${slug}-2027-Audit-Readiness-Report.pdf`;
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 2000);
    } finally {
      setDownloadingAuditPdf(false);
    }
  }

  async function handleDownloadPlaybookPdf() {
    if (downloadingPlaybookPdf) return;
    setDownloadingPlaybookPdf(true);
    try {
      const res = await fetch("/The_US_Exemption_Certificate_Playbook.pdf");
      if (!res.ok) throw new Error("Failed to fetch field guide PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "The_US_Exemption_Certificate_Playbook.pdf";
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 2000);
    } finally {
      setDownloadingPlaybookPdf(false);
    }
  }

  const currentQ = stepIdx < QUESTION_STEPS.length ? QUESTION_STEPS[stepIdx] : null;
  const progressPct = Math.round(((stepIdx + 1) / 9) * 100);

  return (
    <div className="rc-topo-shell">
      {/* Organic Topographic Contour Backdrop */}
      <div className="rc-topo-backdrop" aria-hidden="true">
        <svg className="rc-topo-bg-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <g fill="none" stroke="#cfd8c8" strokeWidth="1">
            <path d="M-80 180 C 180 120, 320 260, 560 190 S 980 80, 1280 210 S 1520 180, 1600 140" />
            <path d="M-80 230 C 170 170, 330 310, 580 240 S 990 130, 1290 260 S 1520 230, 1600 190" />
            <path d="M-80 285 C 160 225, 340 365, 600 295 S 1000 185, 1300 315 S 1520 285, 1600 245" />
            <path d="M-80 560 C 200 490, 390 620, 660 540 S 1060 440, 1340 570 S 1520 530, 1600 500" />
            <path d="M-80 615 C 210 545, 400 675, 670 595 S 1070 495, 1350 625 S 1520 585, 1600 555" />
            <ellipse cx="460" cy="190" rx="180" ry="75" />
            <ellipse cx="1020" cy="700" rx="220" ry="95" />
          </g>
        </svg>
      </div>

      <div className={stepIdx === 8 ? "rc-topo-inner is-report" : "rc-topo-inner"}>
        {/* Centered Breadcrumb matching approved desktop & mobile design */}
        {stepIdx < 8 && (
          <nav className="rc-breadcrumb" aria-label="Breadcrumb">
            <Link href="/" className="rc-breadcrumb-link">Home</Link>
            <span className="rc-breadcrumb-sep" aria-hidden="true">›</span>
            <span className="rc-breadcrumb-cur">Free Readiness Check</span>
          </nav>
        )}

        {/* STEPS 1–7: Fanned 3-Card Deck + Horizontal Extra Cards */}
        {stepIdx < 7 && (() => {
          const isPainStep = stepIdx === 6;
          const stepTitle = isPainStep
            ? "What is slowing your team down most right now?"
            : currentQ?.question || "";
          const stepHint = isPainStep
            ? "Select all that apply so your report highlights the exact fixes you need."
            : currentQ?.hint || "";
          const stepOptions = isPainStep ? PAIN_POINT_OPTIONS : currentQ?.options || [];
          const fanSlots = [
            { opt: stepOptions[1], idx: 1, pos: "is-left" },
            { opt: stepOptions[0], idx: 0, pos: "is-center" },
            { opt: stepOptions[2], idx: 2, pos: "is-right" },
          ].filter((item): item is { opt: StepOption; idx: number; pos: string } => Boolean(item.opt));
          const extraOptions = stepOptions.slice(3);

          const isSelected = (val: string) =>
            isPainStep
              ? answers.painPoints.includes(val)
              : currentQ
              ? answers[currentQ.key] === val
              : false;

          const onChoose = (val: string) => {
            if (isPainStep) {
              togglePainPoint(val);
            } else if (currentQ) {
              handleSelectOption(currentQ.key, val);
            }
          };

          const iconKey = isPainStep ? "certStatus" : currentQ?.key || "statesFocus";

          return (
            <div key={`q-${stepIdx}`} className="rc-fan-stage rc-step-anim">
              <h1 className="rc-q-title">{stepTitle}</h1>
              <p className="rc-q-hint">{stepHint}</p>

              <div className="rc-fan-deck">
                {fanSlots.map(({ opt, idx, pos }) => {
                  const selected = isSelected(opt.value);
                  const numLabel = String(idx + 1).padStart(2, "0");
                  const isDualState = !isPainStep && currentQ?.key === "statesFocus" && opt.value === "both";

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`rc-fan-card ${pos} ${selected ? "selected" : ""}`}
                      onClick={() => onChoose(opt.value)}
                    >
                      {isDualState ? (
                        <div className="rc-fan-icon-pair" aria-hidden="true">
                          <span className="rc-fan-icon-box">
                            <svg viewBox="10.5 152.0 160.3 263.1" className="rc-stack-svg-ca">
                              <path d={CA_PATH} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                            </svg>
                          </span>
                          <span className="rc-fan-plus">+</span>
                          <span className="rc-fan-icon-box">
                            <svg viewBox="256.6 229.2 146.7 119.5" className="rc-stack-svg-co">
                              <path d={CO_PATH} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                            </svg>
                          </span>
                        </div>
                      ) : (
                        <div className="rc-fan-icon-box" aria-hidden="true">
                          <AssessmentCardIcon stepKey={iconKey} value={opt.value} />
                        </div>
                      )}

                      <div className="rc-fan-copy">
                        <span className="rc-fan-title">{opt.title}</span>
                        <span className="rc-fan-sub">{opt.sub}</span>
                      </div>

                      <span className="rc-num-pill" aria-hidden="true">
                        {numLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {extraOptions.length > 0 && (
                <div className="rc-horiz-list">
                  {extraOptions.map((opt, extraIdx) => {
                    const selected = isSelected(opt.value);
                    const numLabel = String(extraIdx + 4).padStart(2, "0");
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className={`rc-horiz-card ${selected ? "selected" : ""}`}
                        onClick={() => onChoose(opt.value)}
                      >
                        <div className="rc-horiz-icon" aria-hidden="true">
                          <AssessmentCardIcon stepKey={iconKey} value={opt.value} />
                        </div>
                        <div className="rc-horiz-copy">
                          <span className="rc-horiz-title">{opt.title}</span>
                          <span className="rc-horiz-sub">{opt.sub}</span>
                        </div>
                        <span className="rc-num-pill" aria-hidden="true">
                          {numLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rc-fan-actions">
                {stepIdx > 0 && (
                  <button
                    type="button"
                    className="rc-btn-back"
                    onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
                  >
                    <ArrowLeft size={16} /> Back
                  </button>
                )}
                <button
                  type="button"
                  className="rc-btn-continue"
                  onClick={() => setStepIdx((s) => Math.min(7, s + 1))}
                >
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            </div>
          );
        })()}

        {/* STEP 8: Contact Form */}
        {stepIdx === 7 && (
          <div className="rc-compact-card">
            <div className="rc-card-body">
              <form key="step-details" className="rc-step-anim" onSubmit={handleSubmit}>
                <h1 className="rc-q-title">Where should we send your report?</h1>
                <p className="rc-q-hint">
                  Your 2027 Audit Score, custom PDF report, and The US Exemption Certificate Playbook (14-page PDF) unlock immediately and are emailed to your inbox.
                </p>

                <div className="rc-contact-form">
                  <div className="rc-contact-row">
                    <div>
                      <label className="rc-field-label" htmlFor="rc-name">
                        Full Name <span style={{ color: "#B91C1C" }}>*</span>
                      </label>
                      <input
                        id="rc-name"
                        type="text"
                        required
                        autoFocus
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="rc-field-input"
                      />
                    </div>
                    <div>
                      <label className="rc-field-label" htmlFor="rc-company">
                        Company Name <span style={{ color: "#B91C1C" }}>*</span>
                      </label>
                      <input
                        id="rc-company"
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Acme Cloud Inc."
                        className="rc-field-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="rc-field-label" htmlFor="rc-email">
                      Work Email <span style={{ color: "#B91C1C" }}>*</span>
                    </label>
                    <input
                      id="rc-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@company.com"
                      className="rc-field-input"
                    />
                  </div>

                  <label className="rc-optin-label">
                    <input
                      type="checkbox"
                      checked={marketingOptIn}
                      onChange={(e) => setMarketingOptIn(e.target.checked)}
                    />
                    <span>Send me 2027 CA &amp; CO sales tax deadline alerts (1-click unsubscribe anytime).</span>
                  </label>

                  {errorMsg && <div className="rc-form-error">{errorMsg}</div>}
                </div>

                <div className="rc-card-nav">
                  <button type="button" className="rc-btn-back" onClick={() => setStepIdx(6)}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  <button type="submit" disabled={submitting} className="rc-btn-continue">
                    {submitting ? "Generating Report & PDFs..." : "View My Audit Report"} <ArrowRight size={16} />
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* STEP 9: Compact Live Animated Audit Report (Matches Approved Fanned-Card Brand Design) */}
        {stepIdx === 8 && result && (() => {
          const arcRadius = 86;
          const arcLen = Math.PI * arcRadius;
          const animatedScore = Math.round(result.score * animProgress);
          const animatedArcPct = Math.max(0, Math.min(100, result.score * animProgress));
          const arcOffset = arcLen * (1 - animatedArcPct / 100);
          const pillarBarColor = (v: number, isDarkCard: boolean) => {
            if (v >= 70) return isDarkCard ? "#22c55e" : "#2e9e4f";
            if (v >= 48) return "#e08e26";
            return "#e0483e";
          };

          const bottleneckIcon = (id: string, idx: number) => {
            if (id === "chasing_buyers") return <FileText size={19} strokeWidth={1.8} />;
            if (id === "new_2027_laws") return <Layers size={19} strokeWidth={1.8} />;
            if (id === "audit_scramble") return <Download size={19} strokeWidth={1.8} />;
            if (id === "avalara_cost") return <DollarSign size={19} strokeWidth={1.8} />;
            if (id === "scattered_pdfs") return <ShieldCheck size={19} strokeWidth={1.8} />;
            if (idx === 0) return <FileText size={19} strokeWidth={1.8} />;
            if (idx === 1) return <Layers size={19} strokeWidth={1.8} />;
            return <Download size={19} strokeWidth={1.8} />;
          };

          const bottlenecks = result.painSolutions.slice(0, 3);

          const handleRunAgain = () => {
            setResult(null);
            setEmailSent(false);
            setAnimProgress(0);
            setStepIdx(0);
          };

          return (
            <div key="step-result" ref={reportTopRef} className="rc-step-anim">
              <div className="rc-report-card rc-report-v3">
                {/* Compact Brand Top Bar (Step 7 of 7) */}
                <div className="rc-r3-topbar">
                  <Link href="/" className="rc-r3-brand">
                    SaaSTaxCalc.com
                  </Link>
                  <div className="rc-r3-top-right">
                    <span className="rc-r3-top-label">Tax Readiness Check</span>
                    <span className="rc-r3-top-div" aria-hidden="true" />
                    <div className="rc-r3-step-meta">
                      <span className="rc-r3-step-txt">Step 7 of 7</span>
                      <div className="rc-r3-dots" aria-hidden="true">
                        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                          <span key={d} className={d === 6 ? "rc-r3-dot active" : "rc-r3-dot"} />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hero Score Gauge */}
                <div className="rc-r3-hero">
                  {emailSent && (
                    <div className="rc-email-pill">
                      <MailCheck size={14} />
                      <span>Report &amp; Guide emailed to {email}</span>
                    </div>
                  )}

                  <h1 className="rc-r3-title">Your 2027 Audit Report</h1>
                  <p className="rc-r3-prep">
                    Prepared for <strong>{fullName || "Your Team"}</strong>
                    {companyName ? ` · ${companyName}` : ""}
                  </p>

                  {/* Animated Semi-Circular Arc Gauge */}
                  <div className="rc-r3-arc-wrap">
                    <svg viewBox="0 0 216 124" className="rc-arc-svg" aria-label={`Score ${result.score} out of 100`}>
                      <path
                        d="M 22 108 A 86 86 0 0 1 194 108"
                        fill="none"
                        stroke="#E3EADD"
                        strokeWidth="16"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 22 108 A 86 86 0 0 1 194 108"
                        fill="none"
                        stroke="#23422b"
                        strokeWidth="16"
                        strokeLinecap="round"
                        strokeDasharray={arcLen}
                        strokeDashoffset={arcOffset}
                      />
                    </svg>
                    <div className="rc-r3-arc-center">
                      <div className="rc-r3-arc-score">
                        <strong>{animatedScore}</strong>
                        <span>/100</span>
                      </div>
                      <span
                        className={`rc-risk-badge ${
                          result.riskLevel === "Low Risk"
                            ? "low"
                            : result.riskLevel === "Moderate Risk"
                            ? "mod"
                            : "high"
                        }`}
                      >
                        {result.riskLevel}
                      </span>
                    </div>
                  </div>

                  <p className="rc-r3-headline">{result.headline}</p>

                  {/* 3 Fanned Tilted Pillar Cards (Exact Signature Visual + Staggered Animation) */}
                  <div className="rc-r3-pillars-fan" role="list" aria-label="Readiness pillar scores">
                    {[
                      { label: "Nexus\nExposure", val: result.pillars.nexus, pos: "is-left is-dark" },
                      { label: "Exemption\nDefense", val: result.pillars.exemption, pos: "is-center" },
                      { label: "Audit\nReadiness", val: result.pillars.audit, pos: "is-right" },
                    ].map((p, idx) => {
                      const pctNow = Math.max(0, Math.min(100, p.val * animProgress));
                      const isDark = idx === 0;
                      return (
                        <div
                          key={p.label}
                          role="listitem"
                          className={`rc-r3-pillar-card ${p.pos}`}
                          style={{ animationDelay: `${idx * 70}ms` }}
                        >
                          <div className="rc-r3-pillar-title">
                            {p.label.split("\n").map((line) => (
                              <span key={line}>{line}</span>
                            ))}
                          </div>
                          <div className="rc-r3-pillar-score">
                            <strong>{Math.round(pctNow)}</strong>
                            <span>/100</span>
                          </div>
                          <div className="rc-r3-pillar-track">
                            <div
                              className="rc-r3-pillar-fill"
                              style={{
                                width: `${pctNow}%`,
                                backgroundColor: pillarBarColor(p.val, isDark),
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 2-Column State Status Row */}
                  <div className="rc-r3-states-grid">
                    <div className="rc-r3-state-card">
                      <span>CALIFORNIA (SB 122)</span>
                      <strong>{result.caStatus}</strong>
                    </div>
                    <div className="rc-r3-state-card">
                      <span>COLORADO (HB 26-1223)</span>
                      <strong>{result.coStatus}</strong>
                    </div>
                  </div>
                </div>

                {/* How SaaSTaxCalc Solves Your Exact Bottlenecks */}
                <div className="rc-r3-bottlenecks">
                  <h2 className="rc-r3-sec-title">How SaaSTaxCalc Solves Your Exact Bottlenecks</h2>
                  <div className="rc-r3-bn-list">
                    {bottlenecks.map((item, idx) => (
                      <div
                        key={item.id}
                        className="rc-r3-bn-card"
                        style={{ animationDelay: `${160 + idx * 60}ms` }}
                      >
                        <div className="rc-r3-bn-ico" aria-hidden="true">
                          {bottleneckIcon(item.id, idx)}
                        </div>
                        <div className="rc-r3-bn-copy">
                          <h3>{item.featureTag}</h3>
                          <p>{item.howWeSolve}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Primary Download PDF & Run Again Actions */}
                <div className="rc-r3-actions">
                  <div className="rc-r3-pdf-row">
                    <button
                      type="button"
                      className="rc-r3-btn-primary"
                      disabled={downloadingAuditPdf}
                      onClick={() => void handleDownloadAuditPdf()}
                    >
                      <Download size={16} />
                      <span>{downloadingAuditPdf ? "Preparing Audit PDF..." : "Download Audit PDF"}</span>
                    </button>
                    <button
                      type="button"
                      className="rc-r3-btn-outline"
                      disabled={downloadingPlaybookPdf}
                      onClick={() => void handleDownloadPlaybookPdf()}
                    >
                      <FileText size={15} />
                      <span>{downloadingPlaybookPdf ? "Preparing..." : "14-Page Playbook (PDF)"}</span>
                    </button>
                  </div>

                  <button type="button" className="rc-r3-rerun" onClick={handleRunAgain}>
                    <RotateCcw size={14} />
                    <span>Run Another Assessment</span>
                  </button>
                </div>

                {/* Compact Preserved Trial & Live Sandbox Footer Strip */}
                <div className="rc-r3-trial-strip">
                  <Link
                    href={`https://app.saastaxcalc.com/signup/?plan=${result.recommendedPlan}`}
                    className="rc-r3-trial-primary"
                  >
                    Start 14-Day Free Trial <ArrowRight size={14} />
                  </Link>
                  <Link href="/try/" className="rc-r3-trial-secondary">
                    Try Live Sandbox <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {waitlistPlan && (
        <EcmWaitlistModal
          planTier={waitlistPlan}
          defaultEmail={email}
          defaultName={fullName}
          companyName={companyName}
          source="readiness_report"
          onClose={() => setWaitlistPlan(null)}
        />
      )}
    </div>
  );
}

const SAVINGS_PLANS = {
  starter: { name: "Starter", monthly: 29, annual: 279, maxCerts: 100 },
  growth: { name: "Growth", monthly: 79, annual: 749, maxCerts: 500 },
  firm: { name: "CPA / Firm", monthly: 149, annual: 1429, maxCerts: 999999 },
} as const;

function fmtUsd(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function SavingsCompareWidget() {
  const [certSliderPos, setCertSliderPos] = useState<number>(0);
  const certCount =
    certSliderPos <= 50
      ? 100 + certSliderPos * 8
      : 500 + (certSliderPos - 50) * 30;
  const [avalaraAnnual, setAvalaraAnnual] = useState<number>(9500);
  const [renewalHikePct, setRenewalHikePct] = useState<number>(25);
  const [billing, setBilling] = useState<"annual" | "monthly">("annual");
  const [waitlistOpen, setWaitlistOpen] = useState(false);

  const calc = useMemo(() => {
    const tier =
      certCount <= 100
        ? SAVINGS_PLANS.starter
        : certCount <= 500
        ? SAVINGS_PLANS.growth
        : SAVINGS_PLANS.firm;
    const stYear1 = billing === "annual" ? tier.annual : tier.monthly * 12;
    const stThreeYear = stYear1 * 3;
    const r = renewalHikePct / 100;
    const avYear1 = avalaraAnnual;
    const avYear2 = avYear1 * (1 + r);
    const avYear3 = avYear2 * (1 + r);
    const avThreeYear = avYear1 + avYear2 + avYear3;
    const year1Saved = Math.max(0, avYear1 - stYear1);
    const threeYearSaved = Math.max(0, avThreeYear - stThreeYear);
    const pctSaved = avYear1 > 0 ? Math.max(0, Math.round((year1Saved / avYear1) * 100)) : 0;
    const stBarPct =
      avThreeYear > 0
        ? Math.max(4, Math.min(100, Math.round((stThreeYear / avThreeYear) * 100)))
        : 10;
    return {
      tier,
      stYear1,
      stThreeYear,
      avYear1,
      avThreeYear,
      year1Saved,
      threeYearSaved,
      pctSaved,
      stBarPct,
    };
  }, [certCount, avalaraAnnual, renewalHikePct, billing]);

  const planSlug = certCount <= 100 ? "starter" : certCount <= 500 ? "growth" : "firm";

  return (
    <section className="avc-calc-box" aria-label="Savings Comparison Calculator">
      <div className="avc-calc-head">
        <div className="avc-calc-title-row">
          <Calculator size={16} color="#FFFFFF" />
          <h2>Avalara CertCapture vs. SaaSTaxCalc ECM</h2>
        </div>
        <div className="avc-calc-billing" role="group" aria-label="Billing interval">
          <button
            type="button"
            className={billing === "annual" ? "active" : ""}
            onClick={() => setBilling("annual")}
          >
            Annual (Save 20%)
          </button>
          <button
            type="button"
            className={billing === "monthly" ? "active" : ""}
            onClick={() => setBilling("monthly")}
          >
            Monthly
          </button>
        </div>
      </div>

      <div className="avc-calc-body">
        <div className="avc-calc-controls">
          <div className="avc-field">
            <div className="avc-field-top">
              <label htmlFor="avc-certs">Active Exemption Certificates</label>
              <strong>
                {certCount >= 2000 ? "2,000+" : certCount.toLocaleString()} certs → {calc.tier.name}
              </strong>
            </div>
            <input
              id="avc-certs"
              type="range"
              min={0}
              max={100}
              step={1}
              value={certSliderPos}
              onChange={(e) => setCertSliderPos(Number(e.target.value))}
              className="avc-range"
            />
            <div className="avc-range-scale">
              <span>Up to 100 (Starter $29)</span>
              <span>Up to 500 (Growth $79)</span>
              <span>Unlimited (CPA / Firm $149)</span>
            </div>
          </div>

          <div className="avc-field">
            <div className="avc-field-top">
              <label htmlFor="avc-av-cost">Current or Quoted Avalara Annual Cost</label>
              <strong>{fmtUsd(avalaraAnnual)} / yr</strong>
            </div>
            <input
              id="avc-av-cost"
              type="range"
              min={3000}
              max={20000}
              step={500}
              value={avalaraAnnual}
              onChange={(e) => setAvalaraAnnual(Number(e.target.value))}
              className="avc-range"
            />
            <div className="avc-range-scale">
              <span>$3,000/yr</span>
              <span>$10,000/yr</span>
              <span>$20,000/yr</span>
            </div>
          </div>

          <div className="avc-field">
            <div className="avc-field-top">
              <span>Estimated Annual Avalara Renewal Increase</span>
              <strong>{renewalHikePct}% / yr</strong>
            </div>
            <div className="avc-hike-pills">
              {[0, 20, 25, 35].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={renewalHikePct === pct ? "active" : ""}
                  onClick={() => setRenewalHikePct(pct)}
                >
                  {pct === 0 ? "0% (Flat)" : `+${pct}% / yr`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="avc-calc-output">
          <div className="avc-save-hero">
            <div>
              <span className="avc-save-lbl">Year 1 Savings</span>
              <div className="avc-save-val">{fmtUsd(calc.year1Saved)}</div>
              <span className="avc-save-sub">{calc.pctSaved}% lower annual cost</span>
            </div>
            <div className="avc-save-divider" aria-hidden="true" />
            <div>
              <span className="avc-save-lbl">3-Year Total Savings</span>
              <div className="avc-save-val green">{fmtUsd(calc.threeYearSaved)}</div>
              <span className="avc-save-sub">Includes {renewalHikePct}%/yr renewal hikes</span>
            </div>
          </div>

          <div className="avc-bars">
            <div className="avc-bar-row">
              <div className="avc-bar-meta">
                <span>Avalara CertCapture (3-Yr Total)</span>
                <strong>{fmtUsd(calc.avThreeYear)}</strong>
              </div>
              <div className="avc-bar-track">
                <div className="avc-bar-fill av" style={{ width: "100%" }} />
              </div>
            </div>

            <div className="avc-bar-row">
              <div className="avc-bar-meta">
                <span>
                  SaaSTaxCalc {calc.tier.name} ({fmtUsd(calc.stYear1)}/yr · 3-Yr Total)
                </span>
                <strong>{fmtUsd(calc.stThreeYear)}</strong>
              </div>
              <div className="avc-bar-track">
                <div className="avc-bar-fill st" style={{ width: `${calc.stBarPct}%` }} />
              </div>
            </div>
          </div>

          <p style={{ fontSize: "12px", color: "#556256", margin: "8px 0 10px" }}>
            Source: Annual discount reflects published{" "}
            <Link href="/pricing/">SaaSTaxCalc pricing</Link>; renewal-hike presets and savings percentages are illustrative estimates from your inputs.
          </p>
          <Link
            href={`https://app.saastaxcalc.com/signup/?plan=${planSlug}`}
            className="avc-calc-cta"
            style={{ display: "inline-flex", justifyContent: "center", alignItems: "center", gap: "6px", width: "100%", textDecoration: "none" }}
          >
            Try {calc.tier.name} Free for 14 Days ({fmtUsd(calc.stYear1)}/yr after trial) <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {waitlistOpen && (
        <EcmWaitlistModal
          planTier={planSlug}
          billingInterval={billing}
          source="avalara_savings_calc"
          onClose={() => setWaitlistOpen(false)}
        />
      )}
    </section>
  );
}
