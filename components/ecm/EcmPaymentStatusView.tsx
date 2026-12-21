"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Download,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { ECM_PLAN_LIMITS, EcmUserAccount, getPlanPriceUsd } from "@/lib/ecm/ecmTypes";
import { triggerBrowserDownload } from "@/lib/ecm/ecmExport";
import "@/components/ecm/EcmPaymentStatusStyles.css";

export interface CheckoutStatusNotice {
  status: "processing" | "succeeded" | "pending" | "failed" | "cancelled";
  planTier?: string;
  previousPlanTier?: string;
  billingInterval?: "monthly" | "annual";
  checkoutUrl?: string;
  sessionId?: string;
  isPlanChange?: boolean;
  message?: string;
  checking?: boolean;
}

interface BillingInvoiceSummary {
  paymentId?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  canDownloadInvoice?: boolean;
  amountFormatted?: string;
  subtotalFormatted?: string;
  taxFormatted?: string;
  cardBrand?: string;
  cardLast4?: string;
  paymentMethodLabel?: string;
  nextBillingDate?: string;
  nextBillingAmountFormatted?: string;
}

function normalizeTier(raw?: string): "starter" | "growth" | "firm" {
  if (raw === "growth" || raw === "firm") return raw;
  return "starter";
}

function formatMoney(amount: number): string {
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatCurrencyCents(cents: number, currency = "USD"): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return formatMoney(amount);
  }
}

function parsePaymentMethod(raw?: string): {
  cardBrand: string;
  cardLast4?: string;
  paymentMethodLabel?: string;
} {
  const clean = String(raw || "").trim();
  if (!clean) return { cardBrand: "Card" };
  const match = clean.match(/^(.+?)\s*••••\s*(\d{4})$/);
  if (match) {
    return {
      cardBrand: match[1].trim() || "Card",
      cardLast4: match[2],
      paymentMethodLabel: clean,
    };
  }
  return {
    cardBrand: clean,
    paymentMethodLabel: clean,
  };
}

function formatDateNice(iso?: string): string {
  if (!iso) {
    const next = new Date();
    next.setMonth(next.getMonth() + 1);
    return next.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Dense, slow, celebratory confetti canvas animation for confirmed payments.
 * Launches 220 multi-shape particles in two gentle waves with realistic 3D tumble
 * and slow downward drift without blocking any clicks.
 */
function PaymentConfettiCanvas({ triggerKey }: { triggerKey: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const colors = [
      "#193b25",
      "#234f33",
      "#16a34a",
      "#22c55e",
      "#f59e0b",
      "#52796f",
      "#84a98c",
      "#d97706",
      "#10b981",
      "#facc15",
    ];

    interface Piece {
      x: number;
      y: number;
      vx: number;
      vy: number;
      w: number;
      h: number;
      color: string;
      shape: "rect" | "ribbon" | "circle";
      rot: number;
      vrot: number;
      tilt: number;
      vtilt: number;
      swayPhase: number;
      swayAmp: number;
      opacity: number;
      delayMs: number;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const pieces: Piece[] = [];

    for (let i = 0; i < 220; i++) {
      const isSecondWave = i >= 125;
      const shapeRand = Math.random();
      const shape: Piece["shape"] =
        shapeRand < 0.5 ? "rect" : shapeRand < 0.82 ? "ribbon" : "circle";
      pieces.push({
        x: Math.random() * width,
        y: -20 - Math.random() * (isSecondWave ? 260 : 180),
        vx: (Math.random() - 0.5) * 1.15,
        vy: 0.85 + Math.random() * 1.45,
        w: shape === "ribbon" ? 6 + Math.random() * 5 : 7 + Math.random() * 6,
        h: shape === "ribbon" ? 16 + Math.random() * 10 : 6 + Math.random() * 6,
        color: colors[i % colors.length],
        shape,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.055,
        tilt: Math.random() * Math.PI * 2,
        vtilt: 0.03 + Math.random() * 0.045,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.35 + Math.random() * 0.85,
        opacity: 0.92,
        delayMs: isSecondWave ? 900 + Math.random() * 750 : Math.random() * 450,
      });
    }

    const startTime = performance.now();
    const maxDurationMs = 7800;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let alive = 0;
      for (const p of pieces) {
        if (elapsed < p.delayMs) {
          alive++;
          continue;
        }
        p.swayPhase += 0.022;
        p.x += p.vx + Math.sin(p.swayPhase) * p.swayAmp;
        p.y += p.vy;
        p.vy = Math.min(2.35, p.vy + 0.0045);
        p.rot += p.vrot;
        p.tilt += p.vtilt;

        if (elapsed > maxDurationMs - 1600) {
          p.opacity = Math.max(0, p.opacity - 0.015);
        }

        if (p.y < height + 40 && p.opacity > 0.02) {
          alive++;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(p.tilt))));
          ctx.fillStyle = p.color;
          if (p.shape === "circle") {
            ctx.beginPath();
            ctx.arc(0, 0, p.w * 0.48, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          }
          ctx.restore();
        }
      }

      if (alive > 0 && elapsed < maxDurationMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [triggerKey]);

  return <canvas ref={canvasRef} className="stc-pay-confetti-canvas" aria-hidden="true" />;
}

export function EcmPaymentStatusView({
  statusNotice,
  org,
  onStatusChange,
  onViewBillingDetails,
  onReturnToWorkspace,
  onRetryCheckout,
  onPaymentSucceededSync,
  retryingCheckout = false,
}: {
  statusNotice: CheckoutStatusNotice;
  org: EcmUserAccount;
  onStatusChange: (next: CheckoutStatusNotice) => void;
  onViewBillingDetails: () => void;
  onReturnToWorkspace: () => void;
  onRetryCheckout: (tier: "starter" | "growth" | "firm") => void;
  onPaymentSucceededSync?: () => void;
  retryingCheckout?: boolean;
}) {
  const [confettiKey, setConfettiKey] = useState(1);
  const [checkingNow, setCheckingNow] = useState(false);
  const [invoiceMeta, setInvoiceMeta] = useState<BillingInvoiceSummary | null>(null);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [invoiceDownloadError, setInvoiceDownloadError] = useState<string | null>(null);
  const syncedSuccessOnceRef = useRef(false);
  const pollAttemptsRef = useRef(0);

  const targetTier = normalizeTier(statusNotice.planTier || org.planTier);
  const prevTier = normalizeTier(statusNotice.previousPlanTier || org.planTier);
  const interval = statusNotice.billingInterval || (org.billingInterval === "annual" ? "annual" : "monthly");

  const targetMeta = ECM_PLAN_LIMITS[targetTier];
  const prevMeta = ECM_PLAN_LIMITS[prevTier];
  const targetPrice = getPlanPriceUsd(targetTier, interval);
  const prevPrice = getPlanPriceUsd(prevTier, interval);
  const unitLabel = interval === "annual" ? "/yr" : "/mo";

  const showPlanChange = Boolean(statusNotice.isPlanChange && prevTier !== targetTier);

  // Fetch latest invoice & payment method details on confirmation
  useEffect(() => {
    if (statusNotice.status !== "succeeded") return;
    let cancelled = false;
    fetch(`/api/ecm/billing-history/?org_id=${encodeURIComponent(org.id)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((r) => r.json())
      .then(
        (data: {
          ok?: boolean;
          transactions?: Array<{
            paymentId?: string;
            invoiceId?: string;
            totalAmountCents?: number;
            subtotalCents?: number | null;
            taxCents?: number | null;
            currency?: string;
            status?: string;
            paymentMethod?: string;
            canDownloadInvoice?: boolean;
          }>;
          nextBilling?: {
            date?: string;
            amountCents?: number | null;
            currency?: string;
            status?: string;
          } | null;
        }) => {
          if (cancelled || !data?.ok) return;
          const txs = Array.isArray(data.transactions) ? data.transactions : [];
          const latest = txs.find((t) => t.status === "succeeded") || txs[0] || null;
          const parsedMethod = parsePaymentMethod(latest?.paymentMethod);
          const txCurrency = latest?.currency || "USD";
          setInvoiceMeta({
            paymentId: latest?.paymentId || undefined,
            invoiceId: latest?.invoiceId || latest?.paymentId || undefined,
            invoiceNumber: latest?.invoiceId
              ? latest.invoiceId
              : latest?.paymentId
                ? `INV-${latest.paymentId.slice(-6).toUpperCase()}`
                : undefined,
            canDownloadInvoice: Boolean(latest?.canDownloadInvoice && latest?.paymentId),
            amountFormatted:
              latest &&
              typeof latest.totalAmountCents === "number" &&
              (latest.totalAmountCents > 0 || latest.status === "succeeded")
                ? formatCurrencyCents(latest.totalAmountCents, txCurrency)
                : undefined,
            subtotalFormatted:
              latest && typeof latest.subtotalCents === "number"
                ? formatCurrencyCents(latest.subtotalCents, txCurrency)
                : undefined,
            taxFormatted:
              latest && typeof latest.taxCents === "number"
                ? latest.taxCents > 0
                  ? formatCurrencyCents(latest.taxCents, txCurrency)
                  : "$0.00"
                : undefined,
            cardBrand: parsedMethod.cardBrand,
            cardLast4: parsedMethod.cardLast4,
            paymentMethodLabel: parsedMethod.paymentMethodLabel,
            nextBillingDate: data.nextBilling?.date || undefined,
            nextBillingAmountFormatted:
              typeof data.nextBilling?.amountCents === "number"
                ? formatCurrencyCents(data.nextBilling.amountCents, data.nextBilling.currency || "USD")
                : undefined,
          });
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [statusNotice.status, org.id]);

  const handleDownloadInvoice = async () => {
    if (!invoiceMeta?.canDownloadInvoice || !invoiceMeta.paymentId || downloadingInvoice) return;
    setDownloadingInvoice(true);
    setInvoiceDownloadError(null);
    try {
      const res = await fetch(
        `/api/ecm/billing-history/?org_id=${encodeURIComponent(
          org.id
        )}&download_invoice=${encodeURIComponent(invoiceMeta.paymentId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setInvoiceDownloadError(
          err.error || "Invoice PDF is still finalizing — view Billing History in a moment."
        );
        return;
      }
      const blob = await res.blob();
      triggerBrowserDownload(
        blob,
        `SaaSTaxCalc-Invoice-${invoiceMeta.invoiceId || invoiceMeta.paymentId}.pdf`
      );
    } catch {
      setInvoiceDownloadError("Network error while downloading invoice PDF.");
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const verifyPaymentStatus = useCallback(
    async (manual = false) => {
      if (manual) setCheckingNow(true);
      try {
        const sid =
          statusNotice.sessionId ||
          (typeof window !== "undefined"
            ? window.sessionStorage.getItem("ecm_pending_checkout_session_id") ||
              window.localStorage.getItem("ecm_pending_checkout_session_id") ||
              ""
            : "");
        const res = await fetch("/api/ecm/dodo-checkout/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "sync", session_id: sid || undefined, force_refresh: true }),
        });
        const syncData = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          synced?: boolean;
          paymentStatus?: string;
          planTier?: string;
          error?: string;
        };

        const providerStatus = String(syncData?.paymentStatus || "").toLowerCase();
        const planMatchesTarget =
          !statusNotice.planTier ||
          !syncData?.planTier ||
          syncData.planTier.toLowerCase() === statusNotice.planTier.toLowerCase();

        if (
          res.ok &&
          syncData?.ok &&
          (syncData?.synced || providerStatus === "succeeded") &&
          (sid ? true : planMatchesTarget)
        ) {
          try {
            window.sessionStorage.removeItem("ecm_pending_checkout_session_id");
            window.localStorage.removeItem("ecm_pending_checkout_session_id");
            window.localStorage.removeItem("ecm_pending_checkout_context");
          } catch {}
          onStatusChange({
            ...statusNotice,
            status: "succeeded",
            planTier: syncData.planTier || statusNotice.planTier,
            checking: false,
          });
          if (!syncedSuccessOnceRef.current) {
            syncedSuccessOnceRef.current = true;
            onPaymentSucceededSync?.();
          }
          return;
        }

        if (res.ok && providerStatus === "failed") {
          onStatusChange({
            ...statusNotice,
            status: "failed",
            checking: false,
            message:
              "Your card wasn't charged. Please check your card details or try another payment method.",
          });
          return;
        }

        if (res.ok && providerStatus === "cancelled") {
          try {
            window.sessionStorage.removeItem("ecm_pending_checkout_session_id");
            window.localStorage.removeItem("ecm_pending_checkout_session_id");
          } catch {}
          onStatusChange({
            ...statusNotice,
            status: "cancelled",
            checking: false,
          });
          return;
        }

        // Bounded verification: never spin indefinitely on "processing" and never falsely mark transient errors as "cancelled"
        pollAttemptsRef.current += 1;
        if (statusNotice.status === "processing" && (manual || pollAttemptsRef.current >= 5)) {
          onStatusChange({
            ...statusNotice,
            status: "pending",
            checking: false,
            ...(!res.ok
              ? {
                  message:
                    "We couldn't confirm the payment status just yet. Click Refresh status or check Billing details in a moment.",
                }
              : {}),
          });
        }
      } catch {
        pollAttemptsRef.current += 1;
        if (statusNotice.status === "processing" && (manual || pollAttemptsRef.current >= 5)) {
          onStatusChange({
            ...statusNotice,
            status: "pending",
            checking: false,
            message:
              "We couldn't reach the billing server just yet. Click Refresh status or check Billing details in a moment.",
          });
        }
      } finally {
        if (manual) setCheckingNow(false);
      }
    },
    [statusNotice, onStatusChange, onPaymentSucceededSync]
  );

  // Brief bounded verification while confirming a returned payment, ONLY when parent isn't already polling
  useEffect(() => {
    if (statusNotice.status !== "processing" || statusNotice.checking) {
      pollAttemptsRef.current = 0;
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void verifyPaymentStatus(false);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [statusNotice.status, statusNotice.checking, verifyPaymentStatus]);

  const paidTodayText = invoiceMeta?.amountFormatted || formatMoney(targetPrice);
  const nextInvoiceDateText = formatDateNice(invoiceMeta?.nextBillingDate || org.currentPeriodEnd);
  const nextInvoiceAmountText = invoiceMeta?.nextBillingAmountFormatted || formatMoney(targetPrice);

  return (
    <div className="stc-pay-page" role="status" aria-live="polite">
      {statusNotice.status === "succeeded" && (
        <PaymentConfettiCanvas triggerKey={confettiKey} />
      )}

      {/* Minimal Reference Top Header */}
      <header className="stc-pay-topbar">
        <div className="stc-pay-topbar-left">
          <span className="stc-pay-brand">SaaSTaxCalc</span>
          <span className="stc-pay-sep" aria-hidden="true" />
          <button type="button" className="stc-pay-back" onClick={onViewBillingDetails}>
            <ChevronLeft size={16} />
            Billing &amp; subscription
          </button>
        </div>

        {statusNotice.status === "succeeded" && (
          <button
            type="button"
            className="stc-pay-replay-btn"
            onClick={() => setConfettiKey((k) => k + 1)}
          >
            <Sparkles size={13} />
            Replay celebration
          </button>
        )}
      </header>

      {/* Centered Content */}
      <div className="stc-pay-body">
        {/* Status Icon Ring */}
        <div className={`stc-pay-icon-ring is-${statusNotice.status}`}>
          {statusNotice.status === "succeeded" && <Check size={28} strokeWidth={2.5} />}
          {statusNotice.status === "processing" && (
            <RefreshCw size={24} className="stc-pay-spin" />
          )}
          {statusNotice.status === "pending" && <Clock size={26} />}
          {statusNotice.status === "failed" && <AlertCircle size={26} />}
          {statusNotice.status === "cancelled" && <XCircle size={26} />}
        </div>

        {/* Calm, Executive Heading & Subtext */}
        <div className="stc-pay-heading-wrap">
          <h1 className="stc-pay-title">
            {statusNotice.status === "succeeded"
              ? showPlanChange
                ? "Your plan change is confirmed"
                : "Your subscription is confirmed"
              : statusNotice.status === "processing"
              ? "Confirming your payment"
              : statusNotice.status === "pending"
              ? "Finalizing your payment"
              : statusNotice.status === "failed"
              ? "Payment couldn't be completed"
              : "Checkout wasn't completed"}
          </h1>
          <p className="stc-pay-subtitle">
            {statusNotice.message ||
              (statusNotice.status === "succeeded"
                ? `Your ${targetMeta.label} plan is now active.`
                : statusNotice.status === "processing"
                ? "Just a moment while we finalize your subscription."
                : statusNotice.status === "pending"
                ? "Your bank is completing verification. Your plan will activate automatically once approved."
                : statusNotice.status === "failed"
                ? "Your card wasn't charged. Please check your card details or try another payment method."
                : "No charge was made, and your current plan hasn't changed.")}
          </p>
        </div>

        {/* Plan Transition Cards (Matches Reference Image) */}
        <div className="stc-pay-plan-row">
          <div className="stc-pay-plan-box">
            <span className="stc-pay-plan-name">
              {showPlanChange ? prevMeta.label : "14-Day Free Trial"}
            </span>
            <div className="stc-pay-plan-price-line">
              <span className="stc-pay-plan-price">
                {showPlanChange ? `$${prevPrice.toLocaleString()}` : "$0"}
                <span className="stc-pay-plan-unit">{showPlanChange ? unitLabel : "/trial"}</span>
              </span>
            </div>
          </div>

          <span className="stc-pay-arrow stc-pay-arrow-desktop" aria-hidden="true">
            <ArrowRight size={20} />
          </span>
          <span className="stc-pay-arrow stc-pay-arrow-mobile" aria-hidden="true">
            <ArrowDown size={20} />
          </span>

          <div
            className={`stc-pay-plan-box ${
              statusNotice.status === "succeeded"
                ? "is-target-success"
                : statusNotice.status === "processing" || statusNotice.status === "pending"
                ? "is-target-processing"
                : statusNotice.status === "failed"
                ? "is-target-failed"
                : ""
            }`}
          >
            <span className="stc-pay-plan-name">{targetMeta.label}</span>
            <div className="stc-pay-plan-price-line">
              <span className="stc-pay-plan-price">
                ${targetPrice.toLocaleString()}
                <span className="stc-pay-plan-unit">{unitLabel}</span>
              </span>
              <span className={`stc-pay-effective-pill is-${statusNotice.status}`}>
                {statusNotice.status === "succeeded"
                  ? "Effective today"
                  : statusNotice.status === "processing"
                  ? "Confirming"
                  : statusNotice.status === "pending"
                  ? "Pending approval"
                  : statusNotice.status === "failed"
                  ? "Not charged"
                  : "Unchanged"}
              </span>
            </div>
          </div>
        </div>

        {/* Itemized Summary Card (Matches Reference Image) */}
        <div className="stc-pay-breakdown-card">
          <div className="stc-pay-breakdown-rows">
            <div className="stc-pay-b-row">
              <span>
                <strong>{targetMeta.label} plan</strong> ({interval === "annual" ? "Annual billing" : "Monthly billing"})
              </span>
              <span>{invoiceMeta?.subtotalFormatted || formatMoney(targetPrice)}</span>
            </div>
            <div className="stc-pay-b-row">
              <span>Certificate capacity</span>
              <span>
                {ECM_PLAN_LIMITS[targetTier].maxCerts >= 9999
                  ? "Unlimited certificates"
                  : `Up to ${ECM_PLAN_LIMITS[targetTier].maxCerts.toLocaleString()} certificates`}
              </span>
            </div>
            <div className="stc-pay-b-row">
              <span>Tax</span>
              <span>{invoiceMeta?.taxFormatted || "Included at checkout"}</span>
            </div>
          </div>
          <div className="stc-pay-b-total">
            <span>
              {statusNotice.status === "succeeded"
                ? "Paid today"
                : statusNotice.status === "failed" || statusNotice.status === "cancelled"
                ? "Amount charged"
                : "Total"}
            </span>
            <span>
              {statusNotice.status === "failed" || statusNotice.status === "cancelled"
                ? "$0.00"
                : paidTodayText}
            </span>
          </div>
        </div>

        {/* Next Invoice & Invoice Download Strips (on Success) */}
        {statusNotice.status === "succeeded" && (
          <>
            <div className="stc-pay-strip">
              <span className="stc-pay-strip-item">
                <Calendar size={16} color="#556256" />
                <span>
                  <strong style={{ color: "#0d203d" }}>Next invoice</strong> · {nextInvoiceDateText} ·{" "}
                  <strong style={{ color: "#0d203d" }}>{nextInvoiceAmountText}</strong>
                </span>
              </span>
            </div>

            <div className="stc-pay-strip">
              <span className="stc-pay-strip-item">
                <CreditCard size={16} color="#556256" />
                <span>
                  <strong style={{ color: "#0d203d" }}>Invoice</strong>{" "}
                  {invoiceMeta?.invoiceNumber || "Available shortly"}
                </span>
              </span>
              <span className="stc-pay-strip-divider" aria-hidden="true" />
              {invoiceMeta?.canDownloadInvoice && invoiceMeta.paymentId ? (
                <button
                  type="button"
                  className="stc-pay-download-link"
                  disabled={downloadingInvoice}
                  onClick={() => void handleDownloadInvoice()}
                >
                  <Download size={15} />
                  {downloadingInvoice ? "Downloading…" : "Download invoice"}
                </button>
              ) : (
                <button
                  type="button"
                  className="stc-pay-download-link"
                  onClick={onViewBillingDetails}
                >
                  <Download size={15} />
                  View billing history
                </button>
              )}
              <span className="stc-pay-strip-divider" aria-hidden="true" />
              <span className="stc-pay-strip-item">
                <span className="stc-pay-card-badge">
                  {invoiceMeta?.cardBrand || "Card"}
                </span>
                <span>
                  {invoiceMeta?.cardLast4
                    ? `Ending ${invoiceMeta.cardLast4}`
                    : invoiceMeta?.paymentMethodLabel
                      ? "Verified"
                      : "Verified payment"}
                </span>
              </span>
            </div>

            {invoiceDownloadError && (
              <div className="stc-pay-receipt-note" style={{ color: "#b91c1c" }}>
                <AlertCircle size={16} color="#b91c1c" />
                <span>{invoiceDownloadError}</span>
              </div>
            )}

            <div className="stc-pay-receipt-note">
              <CheckCircle2 size={16} color="#16a34a" />
              <span>
                A receipt has been sent to <strong>{org.email || org.replyToEmail}</strong>.
              </span>
            </div>
          </>
        )}

        {/* Bottom Action Buttons */}
        <div className="stc-pay-actions">
          {statusNotice.status === "succeeded" && (
            <>
              <button
                type="button"
                className="stc-pay-btn-primary"
                onClick={onViewBillingDetails}
              >
                View billing details
              </button>
              <button
                type="button"
                className="stc-pay-btn-link"
                onClick={onReturnToWorkspace}
              >
                Return to workspace
              </button>
            </>
          )}

          {statusNotice.status === "processing" && (
            <button
              type="button"
              className="stc-pay-btn-secondary"
              disabled={checkingNow || Boolean(statusNotice.checking)}
              onClick={() => void verifyPaymentStatus(true)}
            >
              <RefreshCw size={14} className="stc-pay-spin" />
              Confirming payment…
            </button>
          )}

          {statusNotice.status === "pending" && (
            <>
              <button
                type="button"
                className="stc-pay-btn-primary"
                disabled={checkingNow}
                onClick={() => void verifyPaymentStatus(true)}
              >
                <RefreshCw size={14} className={checkingNow ? "stc-pay-spin" : ""} />
                {checkingNow ? "Checking…" : "Refresh status"}
              </button>
              <button
                type="button"
                className="stc-pay-btn-link"
                onClick={onViewBillingDetails}
              >
                View billing details
              </button>
            </>
          )}

          {(statusNotice.status === "failed" || statusNotice.status === "cancelled") && (
            <>
              <button
                type="button"
                className="stc-pay-btn-primary"
                disabled={Boolean(retryingCheckout)}
                onClick={() => onRetryCheckout(targetTier)}
              >
                {retryingCheckout
                  ? "Opening checkout…"
                  : statusNotice.status === "failed"
                    ? "Try another payment method"
                    : "Continue to checkout"}
              </button>
              <button
                type="button"
                className="stc-pay-btn-link"
                onClick={onReturnToWorkspace}
              >
                Return to workspace
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
