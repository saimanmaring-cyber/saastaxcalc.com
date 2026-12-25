"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Layers,
  Mail,
  MapPin,
  Play,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  ALL_US_STATES_51,
  EXEMPTION_TYPE_LABELS,
  EcmCustomer,
  EcmCustomerStatus,
  EcmSavedReportEntry,
  EcmWorkspaceState,
  evaluateCustomerNexus,
  getCustomerAllStates,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import {
  computeCustomerStatusForState,
  computeLiveCustomerStatus,
  daysUntilDate,
  getMostUrgentActiveCertificate,
  parseStrictCalendarDate,
} from "@/lib/ecm/ecmValidator";
import { formatAuditAction } from "@/components/ecm/EcmDashboardSubpages";
import {
  buildCleanCsv,
  buildComplianceWorkbookSheets,
  buildCustomerExportRows,
  buildXlsxBlob,
  formatFriendlyStatus,
  triggerBrowserDownload,
} from "@/lib/ecm/ecmExport";
import {
  UsNexusMap,
  UsStateCoverageDatum,
  UsStateCoverageStatus,
} from "@/components/ecm/UsNexusMap";

interface EcmReportsViewProps {
  ws: EcmWorkspaceState;
  availableStates: string[];
  exportStateScope: string;
  onChangeExportStateScope: (scope: string) => void;
  onDownloadAuditZip: (scopeOverride?: string) => void;
  onToast: (msg: string) => void;
  canExportAudit?: boolean;
  canManageSettings?: boolean;
  isAccountLocked?: boolean;
  onOpenBilling?: () => void;
  onSaveDigestSettings?: (
    cadence: "off" | "weekly" | "monthly",
    recipientEmail: string
  ) => void | boolean | Promise<void | boolean>;
  onSaveSavedReports?: (entries: EcmSavedReportEntry[]) => void | Promise<void>;
  onOpenCustomerDrawer?: (customerId: string, tab?: "details" | "review" | "activity") => void;
  onNavigateToAlerts?: () => void;
  isLoading?: boolean;
}

type ReportsTab = "overview" | "certificates" | "nexus" | "renewals" | "exports";
type TrendFocus = "valid" | "expired" | "pending";
type TrendGranularity = "monthly" | "weekly";
type RenewalWindowFilter = "all" | "past_due" | "0_30" | "31_60" | "61_90";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function smoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  let d = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

function roundPercentagesTo100(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + Math.max(0, n), 0);
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((n) => (Math.max(0, n) / total) * 100);
  const floored = exact.map((v) => Math.floor(v));
  const remainder = 100 - floored.reduce((s, v) => s + v, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx], count: counts[idx] }))
    .sort((a, b) => b.frac - a.frac || b.count - a.count || a.idx - b.idx);
  for (let i = 0; i < remainder && i < order.length; i++) {
    floored[order[i].idx] += 1;
  }
  return floored;
}

function getCertsForState(customer: EcmCustomer, stateCode: string) {
  const st = stateCode.toUpperCase();
  return getCustomerCertificates(customer).filter((cert) => {
    const covered = (cert.coveredStates || []).map((s) => s.toUpperCase());
    const primary = (cert.stateCode || "").toUpperCase();
    return primary === st || covered.includes(st);
  });
}

function getScopedCustomerStatus(customer: EcmCustomer, scopeUpper: string): EcmCustomerStatus {
  if (!scopeUpper || scopeUpper === "ALL") return computeLiveCustomerStatus(customer);
  return computeCustomerStatusForState(customer, scopeUpper);
}

function getScopedUrgentCert(customer: EcmCustomer, scopeUpper: string) {
  if (!scopeUpper || scopeUpper === "ALL") {
    return getMostUrgentActiveCertificate(customer)?.cert;
  }
  const stateCerts = getCertsForState(customer, scopeUpper);
  if (stateCerts.length === 0) return undefined;
  const withExp = stateCerts
    .filter((cert) => cert.reviewStatus !== "rejected" && cert.reviewStatus !== "pending_review" && cert.expirationDate)
    .map((cert) => ({ cert, days: daysUntilDate(cert.expirationDate || "") }))
    .filter((x): x is { cert: (typeof stateCerts)[number]; days: number } => x.days !== null)
    .sort((a, b) => a.days - b.days);
  const activeExp = withExp.find((x) => x.days >= 0);
  if (activeExp) return activeExp.cert;
  if (withExp.length > 0) return withExp[withExp.length - 1].cert;
  return stateCerts[0];
}

/* ============================================================================
   Certificate Status Donut Chart (Brand Theme)
   ============================================================================ */
interface DonutSegment {
  key: "valid" | "expired" | "pending" | "other";
  label: string;
  count: number;
  pct: number;
  color: string;
  filterValue: string;
}

function CertificateStatusDonut({
  total,
  segments,
  onSelectFilter,
}: {
  total: number;
  segments: DonutSegment[];
  onSelectFilter: (statusFilter: string) => void;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const size = 132;
  const cx = size / 2;
  const cy = size / 2;
  const r = 48;
  const strokeW = 19;
  const circumference = 2 * Math.PI * r;

  const safeTotal = Math.max(1, total);
  let cumulativeFrac = 0;
  const arcs = segments.map((seg) => {
    const frac = seg.count / safeTotal;
    const dashLen = frac * circumference;
    const dashOffset = -cumulativeFrac * circumference;
    cumulativeFrac += frac;
    return { ...seg, frac, dashLen, dashOffset };
  });

  const activeSeg = hoveredKey ? segments.find((s) => s.key === hoveredKey) : null;

  return (
    <div className="ecm2-rep-donut-body">
      <div className="ecm2-rep-donut-wrap">
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Certificate status breakdown">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#e8ece2"
            strokeWidth={strokeW}
          />
          {total > 0 &&
            arcs.map((arc) => {
              if (arc.count <= 0) return null;
              const isHl = hoveredKey === arc.key;
              return (
                <circle
                  key={arc.key}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={isHl ? strokeW + 3 : strokeW}
                  strokeDasharray={`${Math.max(1.5, arc.dashLen - 1.2)} ${circumference}`}
                  strokeDashoffset={arc.dashOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  style={{ cursor: "pointer", transition: "stroke-width 0.14s ease" }}
                  onMouseEnter={() => setHoveredKey(arc.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => onSelectFilter(arc.filterValue)}
                />
              );
            })}
        </svg>
        <div className="ecm2-rep-donut-center">
          <strong>{activeSeg ? activeSeg.count : total}</strong>
          <span>{activeSeg ? activeSeg.label : "Accounts"}</span>
        </div>
      </div>

      <div className="ecm2-rep-donut-legend">
        {segments.map((seg) => (
          <button
            key={seg.key}
            type="button"
            className={`ecm2-rep-donut-row ${hoveredKey === seg.key ? "is-hl" : ""}`}
            onMouseEnter={() => setHoveredKey(seg.key)}
            onMouseLeave={() => setHoveredKey(null)}
            onClick={() => onSelectFilter(seg.filterValue)}
          >
            <span className="ecm2-rep-donut-row-top">
              <i style={{ background: seg.color }} />
              <span>{seg.label}</span>
            </span>
            <span className="ecm2-rep-donut-row-sub">
              {seg.count} ({seg.pct.toFixed(1)}%)
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   Certificate Activity Trend Chart (Monthly / Weekly + Brand Theme)
   ============================================================================ */
function CompactActivityTrendChart({
  customers,
  monthsCount,
  focusSeries,
  onChangeFocus,
  compareMode = "prev",
  scopeUpper = "ALL",
}: {
  customers: EcmWorkspaceState["customers"];
  monthsCount: number;
  focusSeries: TrendFocus;
  onChangeFocus: (f: TrendFocus) => void;
  compareMode?: "prev" | "yoy" | "none";
  scopeUpper?: string;
}) {
  const [granularity, setGranularity] = useState<TrendGranularity>("monthly");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;

  const series = useMemo(() => {
    const now = new Date();
    const pts: {
      label: string;
      fullLabel: string;
      valid: number;
      expired: number;
      pending: number;
    }[] = [];

    const nowMs = now.getTime();
    const classifyAt = (endMs: number) => {
      let valid = 0;
      let pending = 0;
      let expired = 0;
      for (const c of customers) {
        const certs = scopeUpper === "ALL" ? getCustomerCertificates(c) : getCertsForState(c, scopeUpper);
        const earliestCertMs = certs.reduce((min, cert) => {
          const t = Date.parse(cert.uploadedAt || cert.signedDate || "");
          return Number.isFinite(t) && t < min ? t : min;
        }, Number.POSITIVE_INFINITY);
        const createdMs = Date.parse(c.createdAt || "");
        const effectiveCreatedMs = Number.isFinite(createdMs) ? createdMs : earliestCertMs;
        if (Number.isFinite(effectiveCreatedMs) && effectiveCreatedMs > endMs) continue;
        if (certs.length === 0 || (Number.isFinite(earliestCertMs) && earliestCertMs > endMs)) {
          pending++;
          continue;
        }
        const st = getScopedCustomerStatus(c, scopeUpper);
        const urgentCert = getScopedUrgentCert(c, scopeUpper);
        const expRaw = urgentCert?.expirationDate;
        const parsedExp = expRaw ? parseStrictCalendarDate(expRaw) : null;
        const expEndMs = parsedExp
          ? new Date(parsedExp.getFullYear(), parsedExp.getMonth(), parsedExp.getDate(), 23, 59, 59).getTime()
          : expRaw
            ? Date.parse(expRaw)
            : NaN;
        if (Number.isFinite(expEndMs) && expEndMs < endMs && st !== "needs_fix" && st !== "pending_review") {
          expired++;
        } else if (
          st === "valid" ||
          st === "expiring_soon" ||
          (st === "expired" && Number.isFinite(expEndMs) && expEndMs >= endMs)
        ) {
          valid++;
        } else if (st === "expired") {
          expired++;
        } else {
          pending++;
        }
      }
      return { valid, pending, expired };
    };

    if (granularity === "monthly") {
      for (let i = monthsCount - 1; i >= 0; i--) {
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
        const endMs = Math.min(endOfMonth.getTime(), nowMs);
        const label = MONTH_NAMES[endOfMonth.getMonth()];
        const fullLabel = `${label} ${endOfMonth.getFullYear()}`;
        const counts = classifyAt(endMs);
        pts.push({ label, fullLabel, ...counts });
      }
      return pts;
    }

    // Weekly granularity (last 12 weeks)
    const weeksCount = Math.min(12, Math.max(6, monthsCount * 2));
    for (let i = weeksCount - 1; i >= 0; i--) {
      const endOfWeek = new Date(nowMs - i * 7 * 86400000);
      const label = `W${weeksCount - i}`;
      const fullLabel = `Week of ${MONTH_NAMES[endOfWeek.getMonth()]} ${endOfWeek.getDate()}`;
      const counts = classifyAt(endOfWeek.getTime());
      pts.push({ label, fullLabel, ...counts });
    }
    return pts;
  }, [customers, monthsCount, granularity, scopeUpper]);

  const W = 560;
  const H = 132;
  const padL = 30;
  const padR = 14;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(4, ...series.map((p) => Math.max(p.valid, p.expired, p.pending)));
  const step = rawMax <= 10 ? 2 : rawMax <= 40 ? 10 : 25;
  const maxY = Math.ceil(rawMax / step) * step;
  const yTicks = [0, Math.round(maxY * 0.5), maxY];

  const xAt = (idx: number) =>
    series.length <= 1 ? padL : padL + (idx / (series.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (val / maxY) * plotH;

  const validPts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.valid) }));
  const pendingPts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.pending) }));
  const expiredPts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.expired) }));

  const validCurve = smoothPath(validPts);
  const pendingCurve = smoothPath(pendingPts);
  const expiredCurve = smoothPath(expiredPts);

  const areaFrom = (curve: string, pts: { x: number; y: number }[]) =>
    pts.length === 0
      ? ""
      : `${curve} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const activePoint = activeIdx !== null ? series[activeIdx] : null;
  const activeX = activeIdx !== null ? xAt(activeIdx) : 0;
  const flipLeft = activeIdx !== null && activeIdx > series.length * 0.6;
  const leftPct = activeIdx !== null ? (activeX / W) * 100 : 0;
  const colW = series.length > 1 ? plotW / (series.length - 1) : plotW;

  const activeArea =
    focusSeries === "valid"
      ? { d: areaFrom(validCurve, validPts), fill: "url(#repValidGrad)" }
      : focusSeries === "expired"
        ? { d: areaFrom(expiredCurve, expiredPts), fill: "url(#repExpiredGrad)" }
        : { d: areaFrom(pendingCurve, pendingPts), fill: "url(#repPendingGrad)" };

  return (
    <div className="ecm2-rep-trend-card">
      <div className="ecm2-rep-trend-head">
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <h3>Certificate Activity Trend</h3>
          {compareMode !== "none" && (
            <span className="ecm2-rep-pill is-sage" style={{ fontSize: "10.5px" }}>
              {compareMode === "yoy" ? "YoY" : "vs. Prev"}
            </span>
          )}
        </div>
        <div className="ecm2-rep-trend-controls">
          <div className="ecm2-rep-trend-pills" role="group" aria-label="Highlight trend series">
            {(["valid", "expired", "pending"] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={focusSeries === k ? "is-active" : ""}
                onClick={() => onChangeFocus(k)}
              >
                {k === "valid" ? "Valid" : k === "expired" ? "Expired" : "Pending"}
              </button>
            ))}
          </div>
          <select
            className="ecm2-rep-head-select"
            aria-label="Trend granularity"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as TrendGranularity)}
          >
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
      </div>

      <div className="ecm2-rep-trend-body-split">
        <div className="ecm2-rep-trend-svg-wrap" onMouseLeave={() => setHoveredIdx(null)}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
          >
            <defs>
              <linearGradient id="repValidGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2c5e3f" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2c5e3f" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="repExpiredGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c95438" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#c95438" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="repPendingGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c897d" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#7c897d" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => {
              const y = yAt(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke="#e4e6dc"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#6c796c"
                    fontWeight="600"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {activeIdx !== null && (
              <line
                x1={activeX}
                y1={padT}
                x2={activeX}
                y2={padT + plotH}
                stroke="#2c5e3f"
                strokeWidth="1.1"
                strokeDasharray="3 3"
                opacity="0.7"
              />
            )}

            <path d={activeArea.d} fill={activeArea.fill} />

            {/* Pending */}
            <path
              d={pendingCurve}
              fill="none"
              stroke="#7c897d"
              strokeWidth={focusSeries === "pending" ? "2" : "1.4"}
              opacity={focusSeries === "pending" ? 1 : 0.7}
            />
            {pendingPts.map((pt, idx) => (
              <circle
                key={`p-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={activeIdx === idx ? 3.8 : 2.3}
                fill="#fcfcf9"
                stroke="#7c897d"
                strokeWidth="1.4"
              />
            ))}

            {/* Expired */}
            <path
              d={expiredCurve}
              fill="none"
              stroke="#c95438"
              strokeWidth={focusSeries === "expired" ? "2" : "1.4"}
              opacity={focusSeries === "expired" ? 1 : 0.8}
            />
            {expiredPts.map((pt, idx) => (
              <circle
                key={`e-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={activeIdx === idx ? 3.8 : 2.3}
                fill="#fcfcf9"
                stroke="#c95438"
                strokeWidth="1.4"
              />
            ))}

            {/* Valid */}
            <path
              d={validCurve}
              fill="none"
              stroke="#2c5e3f"
              strokeWidth={focusSeries === "valid" ? "2.1" : "1.5"}
              opacity={focusSeries === "valid" ? 1 : 0.75}
            />
            {validPts.map((pt, idx) => (
              <circle
                key={`v-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={activeIdx === idx ? 4.2 : 2.6}
                fill="#fcfcf9"
                stroke="#2c5e3f"
                strokeWidth="1.6"
              />
            ))}

            {series.map((p, idx) => (
              <text
                key={`x-${idx}`}
                x={xAt(idx)}
                y={H - 5}
                textAnchor="middle"
                fontSize="10"
                fill={activeIdx === idx ? "#111a16" : "#556256"}
                fontWeight={activeIdx === idx ? "800" : "600"}
              >
                {p.label}
              </text>
            ))}

            {series.map((p, idx) => {
              const cx = xAt(idx);
              const rx = Math.max(padL, cx - colW / 2);
              const rw = Math.min(W - padR - rx, colW);
              return (
                <rect
                  key={`hit-${idx}`}
                  x={rx}
                  y={padT}
                  width={Math.max(14, rw)}
                  height={plotH + 16}
                  fill="transparent"
                  style={{ cursor: "pointer", outline: "none" }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${p.fullLabel}: ${p.valid} valid, ${p.expired} expired, ${p.pending} pending`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  onClick={() => setPinnedIdx((prev) => (prev === idx ? null : idx))}
                />
              );
            })}
          </svg>

          {activePoint && (
            <div
              role="tooltip"
              className="ecm2-rep-tooltip"
              style={{
                left: flipLeft
                  ? undefined
                  : `min(calc(${leftPct.toFixed(1)}% + 8px), calc(100% - 132px))`,
                right: flipLeft
                  ? `min(calc(${(100 - leftPct).toFixed(1)}% + 8px), calc(100% - 132px))`
                  : undefined,
              }}
            >
              <div className="ecm2-rep-tt-head">{activePoint.fullLabel}</div>
              <div className="ecm2-rep-tt-row">
                <span style={{ color: "#86efac" }}>● Valid</span>
                <strong>{activePoint.valid}</strong>
              </div>
              <div className="ecm2-rep-tt-row">
                <span style={{ color: "#fca5a5" }}>● Expired</span>
                <strong>{activePoint.expired}</strong>
              </div>
              <div className="ecm2-rep-tt-row">
                <span style={{ color: "#d8dbd0" }}>● Pending</span>
                <strong>{activePoint.pending}</strong>
              </div>
            </div>
          )}
        </div>

        <div className="ecm2-rep-trend-legend">
          <button
            type="button"
            className={focusSeries === "valid" ? "is-active" : ""}
            onClick={() => onChangeFocus("valid")}
          >
            <i style={{ background: "#2c5e3f" }} /> Valid
          </button>
          <button
            type="button"
            className={focusSeries === "pending" ? "is-active" : ""}
            onClick={() => onChangeFocus("pending")}
          >
            <i style={{ background: "#7c897d" }} /> Pending
          </button>
          <button
            type="button"
            className={focusSeries === "expired" ? "is-active" : ""}
            onClick={() => onChangeFocus("expired")}
          >
            <i style={{ background: "#c95438" }} /> Expired
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   Loading Skeleton & Error Boundary for Reports & Analytics
   ============================================================================ */
function ReportsSkeleton() {
  return (
    <div className="ecm2-rep-page" aria-busy="true" aria-label="Loading reports and analytics">
      <div className="ecm2-rep-header">
        <div className="ecm2-rep-title-col">
          <div className="ecm2-rep-skeleton-bar" style={{ width: 210, height: 24 }} />
          <div className="ecm2-rep-skeleton-bar" style={{ width: 320, maxWidth: "100%", height: 13, marginTop: 6 }} />
        </div>
        <div className="ecm2-rep-header-acts">
          <div className="ecm2-rep-skeleton-bar" style={{ width: 130, height: 34, borderRadius: 9 }} />
          <div className="ecm2-rep-skeleton-bar" style={{ width: 130, height: 34, borderRadius: 9 }} />
          <div className="ecm2-rep-skeleton-bar" style={{ width: 92, height: 34, borderRadius: 9 }} />
        </div>
      </div>

      <div className="ecm2-rep-kpi-row">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="ecm2-rep-kpi-card ecm2-rep-skeleton-card">
            <div className="ecm2-rep-skeleton-bar" style={{ width: 34, height: 34, borderRadius: 9 }} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="ecm2-rep-skeleton-bar" style={{ width: "55%", height: 11 }} />
              <div className="ecm2-rep-skeleton-bar" style={{ width: "40%", height: 20 }} />
            </div>
          </div>
        ))}
      </div>

      <div className="ecm2-rep-bento">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="ecm2-rep-panel ecm2-rep-skeleton-panel">
            <div className="ecm2-rep-skeleton-bar" style={{ width: "48%", height: 15, marginBottom: 14 }} />
            <div className="ecm2-rep-skeleton-bar" style={{ width: "100%", height: 140, borderRadius: 10 }} />
          </div>
        ))}
      </div>

      <div className="ecm2-rep-trends-row">
        {[0, 1].map((idx) => (
          <div key={idx} className="ecm2-rep-panel ecm2-rep-skeleton-panel">
            <div className="ecm2-rep-skeleton-bar" style={{ width: "42%", height: 15, marginBottom: 14 }} />
            <div className="ecm2-rep-skeleton-bar" style={{ width: "100%", height: 130, borderRadius: 10 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

class ReportsErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown) {
    const message = error instanceof Error ? error.message : "An unexpected error occurred while rendering Reports.";
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error("Reports view render error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="ecm2-rep-page">
          <section className="ecm2-rep-error-card" role="alert">
            <AlertTriangle size={22} color="#b43d23" />
            <div>
              <h2>Unable to display Reports &amp; Analytics</h2>
              <p>
                Something went wrong while loading this report view. Your compliance data is safe.
              </p>
            </div>
            <button
              type="button"
              className="ecm2-rep-run-btn"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                this.props.onReset?.();
              }}
            >
              Reload Reports
            </button>
          </section>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ============================================================================
   Main Reports & Analytics View (Brand Theme + Full Backend Sync)
   ============================================================================ */
export function EcmReportsView(props: EcmReportsViewProps) {
  const [resetKey, setResetKey] = useState(0);
  if (props.isLoading) {
    return <ReportsSkeleton />;
  }
  return (
    <ReportsErrorBoundary onReset={() => setResetKey((k) => k + 1)}>
      <EcmReportsViewInner key={resetKey} {...props} />
    </ReportsErrorBoundary>
  );
}

function EcmReportsViewInner({
  ws,
  availableStates,
  exportStateScope,
  onChangeExportStateScope,
  onDownloadAuditZip,
  onToast,
  canExportAudit = true,
  canManageSettings = true,
  isAccountLocked = false,
  onOpenBilling,
  onSaveDigestSettings,
  onSaveSavedReports,
  onOpenCustomerDrawer,
  onNavigateToAlerts,
}: EcmReportsViewProps) {
  const canEditDigest = canManageSettings && !isAccountLocked;
  const [savingDigest, setSavingDigest] = useState(false);
  const [activeTab, setActiveTab] = useState<ReportsTab>("overview");
  const [range, setRange] = useState<"12m" | "6m" | "3m">("12m");
  type CompareMode = "prev" | "yoy" | "none";
  const [compareMode, setCompareMode] = useState<CompareMode>("prev");
  const [digestCadence, setDigestCadence] = useState<"off" | "weekly" | "monthly">(
    ws.branding?.digestCadence === "weekly" || ws.branding?.digestCadence === "monthly"
      ? ws.branding.digestCadence
      : "off"
  );
  const [digestEmail, setDigestEmail] = useState<string>(
    ws.branding?.digestRecipientEmail || ws.org.replyToEmail || ws.org.email || ""
  );
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [mapViewMode, setMapViewMode] = useState<"state" | "nexus_only">("state");
  const [selectedMapState, setSelectedMapState] = useState<string | null>(null);
  const [trendFocus, setTrendFocus] = useState<TrendFocus>("valid");
  const [lastRunMap, setLastRunMap] = useState<Record<string, string>>({});
  const [nexusTableFilter, setNexusTableFilter] = useState<"all" | "missing" | "expiring" | "compliant">("all");
  const [certStatusFilter, setCertStatusFilter] = useState<string>("ALL");
  const [certTypeFilter, setCertTypeFilter] = useState<string>("ALL");
  const [renewalFilter, setRenewalFilter] = useState<RenewalWindowFilter>("all");
  const [certSearch, setCertSearch] = useState("");
  const [certSortKey, setCertSortKey] = useState<"customer" | "state" | "type" | "expiration" | "status">("customer");
  const [certSortDir, setCertSortDir] = useState<"asc" | "desc">("asc");
  const [certPage, setCertPage] = useState(1);
  const [nexusSearch, setNexusSearch] = useState("");
  const [nexusSortKey, setNexusSortKey] = useState<"state" | "total" | "valid" | "expiring" | "missing" | "pct">("missing");
  const [nexusSortDir, setNexusSortDir] = useState<"asc" | "desc">("desc");
  const [nexusPage, setNexusPage] = useState(1);
  const [renewalSearch, setRenewalSearch] = useState("");
  const [renewalSortKey, setRenewalSortKey] = useState<"customer" | "state" | "expiration" | "status">("expiration");
  const [renewalSortDir, setRenewalSortDir] = useState<"asc" | "desc">("asc");
  const [renewalPage, setRenewalPage] = useState(1);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const hasSyncedUrlRef = useRef(false);
  const availableStatesRef = useRef(availableStates);
  availableStatesRef.current = availableStates;

  const orgDigestKey = `${ws.org.id}|${ws.branding?.digestCadence ?? ""}|${ws.branding?.digestRecipientEmail ?? ""}|${ws.org.replyToEmail ?? ""}|${ws.org.email ?? ""}`;
  const [prevDigestKey, setPrevDigestKey] = useState(orgDigestKey);
  if (prevDigestKey !== orgDigestKey) {
    setPrevDigestKey(orgDigestKey);
    setDigestCadence(
      ws.branding?.digestCadence === "weekly" || ws.branding?.digestCadence === "monthly"
        ? ws.branding.digestCadence
        : "off"
    );
    setDigestEmail(
      ws.branding?.digestRecipientEmail || ws.org.replyToEmail || ws.org.email || ""
    );
  }

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExportMenuOpen(false);
        setShowSavedModal(false);
        setShowScheduleModal(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Restore Reports sub-tab and filter state from URL query params on mount & popstate
  useEffect(() => {
    if (typeof window === "undefined") return;
    const validTabs = new Set<ReportsTab>(["overview", "certificates", "nexus", "renewals", "exports"]);
    const validRanges = new Set<"12m" | "6m" | "3m">(["12m", "6m", "3m"]);
    const validCompares = new Set<CompareMode>(["prev", "yoy", "none"]);
    const validCertStatuses = new Set([
      "ALL",
      "valid_active",
      "valid",
      "expiring_soon",
      "pending_review",
      "expired",
      "other_action",
      "missing",
      "needs_fix",
    ]);
    const validRenewalWindows = new Set<RenewalWindowFilter>([
      "all",
      "past_due",
      "0_30",
      "31_60",
      "61_90",
    ]);
    const validNexusFilters = new Set<"all" | "missing" | "expiring" | "compliant">([
      "all",
      "missing",
      "expiring",
      "compliant",
    ]);

    const applyFromUrl = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const rtab = params.get("rtab") as ReportsTab | null;
        setActiveTab(rtab && validTabs.has(rtab) ? rtab : "overview");
        const rRange = params.get("range") as "12m" | "6m" | "3m" | null;
        setRange(rRange && validRanges.has(rRange) ? rRange : "12m");
        const rCompare = params.get("compare") as CompareMode | null;
        setCompareMode(rCompare && validCompares.has(rCompare) ? rCompare : "prev");
        const rState = params.get("state")?.trim().toUpperCase();
        const currentStates = availableStatesRef.current;
        if (rState && (rState === "ALL" || currentStates.includes(rState))) {
          onChangeExportStateScope(rState);
          setSelectedMapState(rState === "ALL" ? null : rState);
        } else {
          onChangeExportStateScope("ALL");
          setSelectedMapState(null);
        }
        const rStatus = params.get("rstatus");
        setCertStatusFilter(rStatus && validCertStatuses.has(rStatus) ? rStatus : "ALL");
        const rWindow = params.get("rwindow") as RenewalWindowFilter | null;
        setRenewalFilter(rWindow && validRenewalWindows.has(rWindow) ? rWindow : "all");
        const rNexus = params.get("rnexus") as "all" | "missing" | "expiring" | "compliant" | null;
        setNexusTableFilter(rNexus && validNexusFilters.has(rNexus) ? rNexus : "all");
      } catch {
        // Ignore malformed URLs
      }
      hasSyncedUrlRef.current = true;
    };

    applyFromUrl();
    window.addEventListener("popstate", applyFromUrl);
    return () => window.removeEventListener("popstate", applyFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Reports sub-tab and filter state back to URL query params
  useEffect(() => {
    if (typeof window === "undefined" || !hasSyncedUrlRef.current) return;
    try {
      const url = new URL(window.location.href);
      if (activeTab !== "overview") url.searchParams.set("rtab", activeTab);
      else url.searchParams.delete("rtab");

      if (range !== "12m") url.searchParams.set("range", range);
      else url.searchParams.delete("range");

      if (compareMode !== "prev") url.searchParams.set("compare", compareMode);
      else url.searchParams.delete("compare");

      const scopeClean = exportStateScope.trim().toUpperCase() || "ALL";
      if (scopeClean !== "ALL") url.searchParams.set("state", scopeClean);
      else url.searchParams.delete("state");

      if (activeTab === "certificates" && certStatusFilter !== "ALL") {
        url.searchParams.set("rstatus", certStatusFilter);
      } else {
        url.searchParams.delete("rstatus");
      }

      if (activeTab === "renewals" && renewalFilter !== "all") {
        url.searchParams.set("rwindow", renewalFilter);
      } else {
        url.searchParams.delete("rwindow");
      }

      if (activeTab === "nexus" && nexusTableFilter !== "all") {
        url.searchParams.set("rnexus", nexusTableFilter);
      } else {
        url.searchParams.delete("rnexus");
      }

      const nextUrl = url.toString();
      if (nextUrl !== window.location.href) {
        window.history.replaceState({}, "", nextUrl);
      }
    } catch {
      // Ignore history errors in restricted browsers
    }
  }, [activeTab, range, compareMode, exportStateScope, certStatusFilter, renewalFilter, nexusTableFilter]);

  const savedReportsList: EcmSavedReportEntry[] = useMemo(
    () => (Array.isArray(ws.branding?.savedReports) ? ws.branding.savedReports : []),
    [ws.branding?.savedReports]
  );

  const effectiveLastRunMap = useMemo(() => {
    const map: Record<string, string> = {};
    const todayKey = new Date().toDateString();
    for (const entry of savedReportsList) {
      if (!entry.reportId || map[entry.reportId]) continue;
      const ts = Date.parse(entry.createdAt);
      if (!Number.isFinite(ts)) continue;
      const d = new Date(ts);
      const timeStr = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
      map[entry.reportId] =
        d.toDateString() === todayKey
          ? timeStr
          : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${timeStr}`;
    }
    return { ...map, ...lastRunMap };
  }, [savedReportsList, lastRunMap]);

  const monthsCount = range === "3m" ? 3 : range === "6m" ? 6 : 12;
  const scopeUpper = exportStateScope.trim().toUpperCase() || "ALL";

  // Clear stale state filter if the current entity/customer list no longer contains that state
  useEffect(() => {
    if (scopeUpper === "ALL") return;
    if (ws.customers.length === 0 || (availableStates.length > 0 && !availableStates.includes(scopeUpper))) {
      onChangeExportStateScope("ALL");
      setSelectedMapState(null);
    }
  }, [scopeUpper, availableStates, ws.customers.length, onChangeExportStateScope]);

  // Reset table pagination whenever the selected state scope changes
  useEffect(() => {
    setCertPage(1);
    setNexusPage(1);
    setRenewalPage(1);
  }, [scopeUpper]);

  const scopedCustomers = useMemo(() => {
    if (scopeUpper === "ALL") return ws.customers;
    return ws.customers.filter((c) => getCustomerAllStates(c).includes(scopeUpper));
  }, [ws.customers, scopeUpper]);

  const analytics = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    let total = 0;
    let inNexusTotal = 0;
    let inNexusValid = 0;
    let valid = 0;
    let pending = 0;
    let expiringSoon = 0;
    let expired = 0;
    let missing = 0;
    let needsFix = 0;
    let certsOnFile = 0;
    let expiringWithin30 = 0;
    let expiring31to60 = 0;
    let expiring61to90 = 0;

    const byType = new Map<string, number>();
    const byState = new Map<
      string,
      {
        state: string;
        total: number;
        valid: number;
        expiring: number;
        pending: number;
        missing: number;
        inNexus: boolean;
      }
    >();

    for (const st of ws.nexusStates || []) {
      const code = st.toUpperCase();
      if (!byState.has(code)) {
        byState.set(code, {
          state: code,
          total: 0,
          valid: 0,
          expiring: 0,
          pending: 0,
          missing: 0,
          inNexus: true,
        });
      }
    }

    const nexusSet = new Set((ws.nexusStates || []).map((s) => s.toUpperCase()));
    for (const c of ws.customers) {
      const states = getCustomerAllStates(c);
      for (const stRaw of states) {
        const st = stRaw.toUpperCase();
        const stateIsInNexus = nexusSet.size > 0 ? nexusSet.has(st) : true;
        const stateLive = computeCustomerStatusForState(c, st);
        const cur = byState.get(st) || {
          state: st,
          total: 0,
          valid: 0,
          expiring: 0,
          pending: 0,
          missing: 0,
          inNexus: stateIsInNexus,
        };
        cur.total++;
        if (stateIsInNexus) cur.inNexus = true;
        if (stateLive === "valid") cur.valid++;
        else if (stateLive === "expiring_soon") cur.expiring++;
        else if (stateLive === "pending_review") cur.pending++;
        else cur.missing++;
        byState.set(st, cur);
      }
    }

    for (const c of scopedCustomers) {
      total++;
      const live = getScopedCustomerStatus(c, scopeUpper);
      const isInNexus =
        scopeUpper !== "ALL"
          ? nexusSet.size > 0
            ? nexusSet.has(scopeUpper)
            : true
          : evaluateCustomerNexus(c, ws.nexusStates).status === "in_nexus";
      if (isInNexus) {
        inNexusTotal++;
        if (live === "valid") inNexusValid++;
      }

      const scopedCerts = scopeUpper === "ALL" ? getCustomerCertificates(c) : getCertsForState(c, scopeUpper);
      if (scopedCerts.length > 0) certsOnFile++;
      if (live === "valid") valid++;
      else if (live === "pending_review") pending++;
      else if (live === "expiring_soon") expiringSoon++;
      else if (live === "expired") expired++;
      else if (live === "needs_fix") needsFix++;
      else missing++;

      byType.set(c.exemptionType, (byType.get(c.exemptionType) || 0) + 1);

      if (live === "valid" || live === "expiring_soon") {
        const exp = getScopedUrgentCert(c, scopeUpper)?.expirationDate;
        if (exp) {
          const daysLeft = daysUntilDate(exp);
          if (daysLeft !== null) {
            if (daysLeft >= 0 && daysLeft <= 30) expiringWithin30++;
            else if (daysLeft > 30 && daysLeft <= 60) expiring31to60++;
            else if (daysLeft > 60 && daysLeft <= 90) expiring61to90++;
          }
        }
      }
    }

    const readinessPct =
      inNexusTotal > 0
        ? Math.round((inNexusValid / inNexusTotal) * 100)
        : total > 0
          ? Math.round((valid / total) * 100)
          : 0;

    const upcomingRenewals = expiringWithin30 + expiring31to60 + expiring61to90;
    const renewalQueue90 = upcomingRenewals + expired;
    const forecastDenominator = Math.max(1, upcomingRenewals);

    // Calendar-accurate period-over-period / Year-over-Year comparison windows
    const curStartMs = new Date(now.getFullYear(), now.getMonth() - monthsCount, now.getDate()).getTime();
    const compEndMs =
      compareMode === "yoy"
        ? new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()).getTime()
        : curStartMs;
    const compStartMs =
      compareMode === "yoy"
        ? new Date(now.getFullYear() - 1, now.getMonth() - monthsCount, now.getDate()).getTime()
        : new Date(now.getFullYear(), now.getMonth() - monthsCount * 2, now.getDate()).getTime();

    const scopedCustomerIds = new Set(scopedCustomers.map((c) => c.id));
    const scopedCustomerEmails = new Set(
      scopedCustomers.map((c) => c.contactEmail.trim().toLowerCase()).filter(Boolean)
    );
    const scopedEmailLogs =
      scopeUpper === "ALL"
        ? ws.emailLogs
        : ws.emailLogs.filter(
            (l) =>
              (l.customerId && scopedCustomerIds.has(l.customerId)) ||
              (l.recipientEmail && scopedCustomerEmails.has(l.recipientEmail.trim().toLowerCase()))
          );
    const curWindowEmailLogs = scopedEmailLogs.filter((l) => {
      if (l.deliveryStatus === "scheduled" || l.deliveryStatus === "canceled") return false;
      const ts = Date.parse(l.sentAt || "");
      return Number.isFinite(ts) && ts >= curStartMs && ts <= nowMs;
    });
    const totalEmails = curWindowEmailLogs.length;
    const sentEmails = curWindowEmailLogs.filter(
      (l) =>
        l.deliveryStatus === "sent" ||
        l.deliveryStatus === "delivered" ||
        l.deliveryStatus === "opened"
    ).length;
    const emailSuccessPct = totalEmails > 0 ? Math.round((sentEmails / totalEmails) * 100) : 0;
    const unsentEmailsPct = totalEmails > 0 ? Math.max(0, 100 - emailSuccessPct) : 0;

    let curPeriodCerts = 0;
    let prevPeriodCerts = 0;
    for (const c of scopedCustomers) {
      const certs = scopeUpper === "ALL" ? getCustomerCertificates(c) : getCertsForState(c, scopeUpper);
      if (certs.length === 0) continue;
      const latestTs = certs.reduce((max, cert) => {
        const t = Date.parse(cert.uploadedAt || c.createdAt || "");
        return Number.isFinite(t) && t > max ? t : max;
      }, 0);
      if (!latestTs) continue;
      if (latestTs >= curStartMs && latestTs <= nowMs) curPeriodCerts++;
      else if (latestTs >= compStartMs && latestTs < compEndMs) prevPeriodCerts++;
    }
    let curPeriodEmails = 0;
    let prevPeriodEmails = 0;
    for (const l of scopedEmailLogs) {
      if (l.deliveryStatus === "scheduled" || l.deliveryStatus === "canceled") continue;
      const ts = Date.parse(l.sentAt || "");
      if (!Number.isFinite(ts)) continue;
      if (ts >= curStartMs && ts <= nowMs) curPeriodEmails++;
      else if (ts >= compStartMs && ts < compEndMs) prevPeriodEmails++;
    }
    const certsDelta = curPeriodCerts - prevPeriodCerts;
    const emailsDelta = curPeriodEmails - prevPeriodEmails;
    const compareSuffix = compareMode === "yoy" ? "YoY" : "vs prev";

    const stateData: Record<string, UsStateCoverageDatum> = {};
    let statesCompliant = 0;
    let statesExpiring = 0;
    let statesMissing = 0;
    let activeStatesCount = 0;

    const stateRows = Array.from(byState.values())
      .map((row) => {
        let status: UsStateCoverageStatus = "not_in_nexus";
        if (row.total > 0) {
          activeStatesCount++;
          if (row.valid === row.total) {
            status = "compliant";
            statesCompliant++;
          } else if (row.missing > 0 || row.pending > 0) {
            status = "missing";
            statesMissing++;
          } else {
            status = "expiring";
            statesExpiring++;
          }
        }
        stateData[row.state] = {
          state: row.state,
          status,
          total: row.total,
          valid: row.valid,
          expiring: row.expiring,
          missing: row.missing,
        };
        return {
          ...row,
          status,
          pct: row.total > 0 ? Math.round((row.valid / row.total) * 100) : 0,
        };
      })
      .sort((a, b) => b.missing - a.missing || b.total - a.total || a.state.localeCompare(b.state));

    const notInNexusStatesCount = Math.max(0, ALL_US_STATES_51.length - activeStatesCount);

    const exemptionSorted = Array.from(byType.entries())
      .map(([key, count]) => ({
        key,
        label:
          EXEMPTION_TYPE_LABELS[key as keyof typeof EXEMPTION_TYPE_LABELS]?.label ||
          key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()),
        count,
      }))
      .sort((a, b) => b.count - a.count);
    const exemptionPcts = roundPercentagesTo100(exemptionSorted.map((e) => e.count));
    const exemptionBreakdown = exemptionSorted.map((e, idx) => ({
      ...e,
      pct: exemptionPcts[idx] ?? 0,
    }));

    // Donut segments matching Certificate Status card
    const donutValid = valid + expiringSoon;
    const donutExpired = expired;
    const donutPending = pending;
    const donutOther = missing + needsFix;
    const donutDenom = Math.max(1, total);

    const donutSegments: DonutSegment[] = [
      {
        key: "valid",
        label: "Valid",
        count: donutValid,
        pct: (donutValid / donutDenom) * 100,
        color: "#2c5e3f",
        filterValue: "valid_active",
      },
      {
        key: "expired",
        label: "Expired",
        count: donutExpired,
        pct: (donutExpired / donutDenom) * 100,
        color: "#c95438",
        filterValue: "expired",
      },
      {
        key: "pending",
        label: "Pending",
        count: donutPending,
        pct: (donutPending / donutDenom) * 100,
        color: "#e8a938",
        filterValue: "pending_review",
      },
      {
        key: "other",
        label: "Other",
        count: donutOther,
        pct: (donutOther / donutDenom) * 100,
        color: "#b7c2b2",
        filterValue: "other_action",
      },
    ];

    return {
      total,
      inNexusTotal,
      inNexusValid,
      valid: donutValid,
      pending,
      expiringSoon,
      expired,
      pastDueCount: expired,
      missing,
      needsFix,
      certsOnFile,
      renewalQueue90,
      upcomingRenewals,
      forecastDenominator,
      expiringWithin30,
      expiring31to60,
      expiring61to90,
      readinessPct,
      totalEmails,
      emailSuccessPct,
      unsentEmailsPct,
      certsDelta,
      emailsDelta,
      compareSuffix,
      exemptionBreakdown,
      donutSegments,
      stateData,
      stateRows,
      activeStatesCount,
      statesCompliant,
      statesExpiring,
      statesMissing,
      notInNexusStatesCount,
    };
  }, [ws.customers, scopedCustomers, scopeUpper, ws.nexusStates, ws.emailLogs, monthsCount, compareMode]);

  const displayedMapData = useMemo(() => {
    if (mapViewMode === "state") return analytics.stateData;
    const filtered: Record<string, UsStateCoverageDatum> = {};
    for (const [code, datum] of Object.entries(analytics.stateData)) {
      const row = analytics.stateRows.find((r) => r.state === code);
      if (row?.inNexus) filtered[code] = datum;
    }
    return filtered;
  }, [analytics.stateData, analytics.stateRows, mapViewMode]);

  const recordSavedRun = (
    reportId: string,
    title: string,
    format: "csv" | "xlsx" | "zip",
    recordCount: number,
    scopeOverride?: string
  ) => {
    if (!canExportAudit) return;
    const label = new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    setLastRunMap((prev) => ({ ...prev, [reportId]: label }));

    if (onSaveSavedReports && !isAccountLocked) {
      const entry: EcmSavedReportEntry = {
        id: `rep_${Date.now()}`,
        reportId,
        title,
        scope: (scopeOverride || exportStateScope).trim().toUpperCase() || "ALL",
        format,
        recordCount,
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...savedReportsList].slice(0, 20);
      void onSaveSavedReports(next);
    }
  };

  const handleExportCsv = (scopeOverride?: string) => {
    if (!canExportAudit) {
      onToast("Your role does not have permission to export compliance reports.");
      return 0;
    }
    const scope = scopeOverride || exportStateScope;
    const { headers, rows, count } = buildCustomerExportRows(ws, scope);
    const csv = buildCleanCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(blob, `compliance-report-${scope.toLowerCase()}-${dateStamp}.csv`);
    setExportMenuOpen(false);
    onToast(`Exported ${count} record${count === 1 ? "" : "s"} to clean CSV.`);
    return count;
  };

  const handleExportGoogleSheets = (scopeOverride?: string) => {
    if (!canExportAudit) {
      onToast("Your role does not have permission to export compliance reports.");
      return 0;
    }
    const scope = scopeOverride || exportStateScope;
    const { count } = buildCustomerExportRows(ws, scope);
    const sheets = buildComplianceWorkbookSheets(ws, scope, formatAuditAction);
    const blob = buildXlsxBlob(sheets);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(
      blob,
      `compliance-report-${scope.toLowerCase()}-${dateStamp}-google-sheets.xlsx`
    );
    setExportMenuOpen(false);
    onToast(
      `Exported 4-tab Google Sheets workbook (.xlsx) for ${scope === "ALL" ? "All States" : scope}.`
    );
    return count;
  };

  const handleRunLibraryReport = (reportId: string, scopeOverride?: string) => {
    const scope = scopeOverride || exportStateScope;
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (!canExportAudit) {
      onToast("Your role does not have permission to export compliance reports.");
      return;
    }
    const scopeNorm = scope.trim().toUpperCase() || "ALL";
    const matchesScope = (c: EcmWorkspaceState["customers"][number]) =>
      scopeNorm === "ALL" ||
      getCustomerAllStates(c).some((s) => s.toUpperCase() === scopeNorm);

    if (reportId === "audit_zip") {
      const scopedCount = ws.customers.filter(matchesScope).length;
      recordSavedRun(reportId, "Review Packet Certificate Export", "zip", scopedCount, scopeNorm);
      onDownloadAuditZip(scopeNorm);
      return;
    }
    if (reportId === "missing_customers") {
      const missingCusts = ws.customers.filter((c) => {
        if (!matchesScope(c)) return false;
        const st = getScopedCustomerStatus(c, scopeNorm);
        return st === "missing" || st === "expired" || st === "needs_fix";
      });
      const headers = ["Company", "Email", "State", "Status", "Expected Form"];
      const rows = missingCusts.map((c) => [
        c.companyName,
        c.contactEmail,
        scopeNorm === "ALL" ? c.stateCode : scopeNorm,
        formatFriendlyStatus(getScopedCustomerStatus(c, scopeNorm)),
        c.expectedForm || "",
      ]);
      const blob = new Blob([buildCleanCsv(headers, rows)], {
        type: "text/csv;charset=utf-8;",
      });
      triggerBrowserDownload(blob, `missing-certificates-${scopeNorm.toLowerCase()}-${dateStamp}.csv`);
      recordSavedRun(reportId, "Missing Certificates by Customer", "csv", missingCusts.length, scopeNorm);
      onToast(`Generated Missing Certificates report (${missingCusts.length} customers).`);
      return;
    }
    if (reportId === "renewal_queue") {
      const queue = ws.customers.filter((c) => {
        if (!matchesScope(c)) return false;
        const st = getScopedCustomerStatus(c, scopeNorm);
        if (st === "expired") return true;
        if (st === "valid" || st === "expiring_soon") {
          const exp = getScopedUrgentCert(c, scopeNorm)?.expirationDate;
          const daysLeft = exp ? daysUntilDate(exp) : null;
          return daysLeft !== null && daysLeft >= 0 && daysLeft <= 90;
        }
        return false;
      });
      const headers = ["Company", "State", "Status", "Expiration Date", "Email"];
      const rows = queue.map((c) => [
        c.companyName,
        scopeNorm === "ALL" ? c.stateCode : scopeNorm,
        formatFriendlyStatus(getScopedCustomerStatus(c, scopeNorm)),
        getScopedUrgentCert(c, scopeNorm)?.expirationDate || "—",
        c.contactEmail,
      ]);
      const blob = new Blob([buildCleanCsv(headers, rows)], {
        type: "text/csv;charset=utf-8;",
      });
      triggerBrowserDownload(blob, `renewal-queue-${scopeNorm.toLowerCase()}-${dateStamp}.csv`);
      recordSavedRun(reportId, "Expiration & Renewal Queue", "csv", queue.length, scopeNorm);
      onToast(`Generated Expiration & Renewal Queue report (${queue.length} accounts).`);
      return;
    }
    if (reportId === "nexus_reg") {
      const scopedRows =
        scopeNorm === "ALL"
          ? analytics.stateRows
          : analytics.stateRows.filter((r) => r.state === scopeNorm);
      const headers = ["State", "Nexus Status", "Accounts", "Valid", "Expiring", "Missing", "Compliance %"];
      const rows = scopedRows.map((r) => [
        r.state,
        r.inNexus ? "In-Nexus" : "Out-of-Nexus",
        r.total,
        r.valid,
        r.expiring,
        r.missing,
        `${r.pct}%`,
      ]);
      const blob = new Blob([buildCleanCsv(headers, rows)], {
        type: "text/csv;charset=utf-8;",
      });
      triggerBrowserDownload(blob, `nexus-registration-${scopeNorm.toLowerCase()}-${dateStamp}.csv`);
      recordSavedRun(reportId, "Nexus & Registration", "csv", scopedRows.length, scopeNorm);
      onToast(`Generated Nexus & Registration report (${scopedRows.length} states).`);
      return;
    }
    if (reportId === "exemption_status") {
      const count = handleExportGoogleSheets(scopeNorm);
      recordSavedRun(reportId, "Exemption Status", "xlsx", count, scopeNorm);
      return;
    }
    const count = handleExportCsv(scopeNorm);
    recordSavedRun(reportId, "Customer Exemption Coverage", "csv", count, scopeNorm);
  };

  const reportCards = [
    {
      id: "exemption_status",
      title: "Exemption Status",
      desc: "All certificates by exemption type and status.",
      icon: <FileText size={14} />,
      targetTab: "certificates" as ReportsTab,
    },
    {
      id: "missing_customers",
      title: "Missing Certificates by Customer",
      desc: "Customers without required exemption certificates.",
      icon: <Users size={14} />,
      targetTab: "certificates" as ReportsTab,
    },
    {
      id: "renewal_queue",
      title: "Expiration & Renewal Queue",
      desc: "Certificates expiring soon and overdue renewals.",
      icon: <Calendar size={14} />,
      targetTab: "renewals" as ReportsTab,
    },
    {
      id: "nexus_reg",
      title: "Nexus & Registration",
      desc: "Nexus status, covered states, and registration requirements.",
      icon: <MapPin size={14} />,
      targetTab: "nexus" as ReportsTab,
    },
    {
      id: "customer_cov",
      title: "Customer Exemption Coverage",
      desc: "Exemption coverage and compliance by customer.",
      icon: <Layers size={14} />,
      targetTab: "certificates" as ReportsTab,
    },
  ];

  const [stateCompliantPct, stateExpiringPct, stateMissingPct] = roundPercentagesTo100([
    analytics.statesCompliant,
    analytics.statesExpiring,
    analytics.statesMissing,
  ]);

  const [share0to30, share31to60, share61to90] = roundPercentagesTo100([
    analytics.expiringWithin30,
    analytics.expiring31to60,
    analytics.expiring61to90,
  ]);

  const forecastRows = [
    {
      id: "0_30" as RenewalWindowFilter,
      label: "0 – 30 days",
      count: analytics.expiringWithin30,
      share: share0to30,
    },
    {
      id: "31_60" as RenewalWindowFilter,
      label: "31 – 60 days",
      count: analytics.expiring31to60,
      share: share31to60,
    },
    {
      id: "61_90" as RenewalWindowFilter,
      label: "61 – 90 days",
      count: analytics.expiring61to90,
      share: share61to90,
    },
  ];

  const totalUpcomingShare = analytics.upcomingRenewals > 0 ? 100 : 0;

  const PAGE_SIZE = 25;

  const filteredRenewals = useMemo(() => {
    const q = renewalSearch.trim().toLowerCase();
    const rows = scopedCustomers.filter((c) => {
      const st = getScopedCustomerStatus(c, scopeUpper);
      const exp = getScopedUrgentCert(c, scopeUpper)?.expirationDate;
      const daysLeft = exp ? daysUntilDate(exp) : null;
      const isUpcoming90 = (st === "valid" || st === "expiring_soon") && daysLeft !== null && daysLeft >= 0 && daysLeft <= 90;
      if (st !== "expired" && !isUpcoming90) return false;
      if (renewalFilter === "past_due" && st !== "expired") return false;
      if (renewalFilter === "0_30" && (!isUpcoming90 || daysLeft === null || daysLeft < 0 || daysLeft > 30)) return false;
      if (renewalFilter === "31_60" && (!isUpcoming90 || daysLeft === null || daysLeft <= 30 || daysLeft > 60)) return false;
      if (renewalFilter === "61_90" && (!isUpcoming90 || daysLeft === null || daysLeft <= 60 || daysLeft > 90)) return false;
      if (!q) return true;
      const certs = getCustomerCertificates(c);
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        c.stateCode.toLowerCase().includes(q) ||
        (c.expectedForm || "").toLowerCase().includes(q) ||
        certs.some(
          (cert) =>
            (cert.formNumber || "").toLowerCase().includes(q) ||
            (cert.stateCode || "").toLowerCase().includes(q)
        )
      );
    });
    const mult = renewalSortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (renewalSortKey === "customer") return mult * a.companyName.localeCompare(b.companyName);
      if (renewalSortKey === "state") return mult * a.stateCode.localeCompare(b.stateCode);
      if (renewalSortKey === "status") {
        return mult * getScopedCustomerStatus(a, scopeUpper).localeCompare(getScopedCustomerStatus(b, scopeUpper));
      }
      const aMs = Date.parse(getScopedUrgentCert(a, scopeUpper)?.expirationDate || "");
      const bMs = Date.parse(getScopedUrgentCert(b, scopeUpper)?.expirationDate || "");
      const aVal = Number.isFinite(aMs) ? aMs : Number.MAX_SAFE_INTEGER;
      const bVal = Number.isFinite(bMs) ? bMs : Number.MAX_SAFE_INTEGER;
      return mult * (aVal - bVal);
    });
  }, [scopedCustomers, scopeUpper, renewalFilter, renewalSearch, renewalSortKey, renewalSortDir]);

  const filteredCertificates = useMemo(() => {
    const q = certSearch.trim().toLowerCase();
    const rows = scopedCustomers.filter((c) => {
      if (certTypeFilter !== "ALL" && c.exemptionType !== certTypeFilter) return false;
      const st = getScopedCustomerStatus(c, scopeUpper);
      if (certStatusFilter === "valid_active") {
        if (st !== "valid" && st !== "expiring_soon") return false;
      } else if (certStatusFilter === "other_action") {
        if (st !== "missing" && st !== "needs_fix") return false;
      } else if (certStatusFilter !== "ALL" && st !== certStatusFilter) {
        return false;
      }
      if (!q) return true;
      const certs = getCustomerCertificates(c);
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        c.stateCode.toLowerCase().includes(q) ||
        (c.expectedForm || "").toLowerCase().includes(q) ||
        certs.some(
          (cert) =>
            (cert.formNumber || "").toLowerCase().includes(q) ||
            (cert.stateCode || "").toLowerCase().includes(q)
        )
      );
    });
    const mult = certSortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (certSortKey === "customer") return mult * a.companyName.localeCompare(b.companyName);
      if (certSortKey === "state") return mult * a.stateCode.localeCompare(b.stateCode);
      if (certSortKey === "type") return mult * a.exemptionType.localeCompare(b.exemptionType);
      if (certSortKey === "status") {
        return mult * getScopedCustomerStatus(a, scopeUpper).localeCompare(getScopedCustomerStatus(b, scopeUpper));
      }
      const aMs = Date.parse(getScopedUrgentCert(a, scopeUpper)?.expirationDate || "");
      const bMs = Date.parse(getScopedUrgentCert(b, scopeUpper)?.expirationDate || "");
      const aVal = Number.isFinite(aMs) ? aMs : Number.MAX_SAFE_INTEGER;
      const bVal = Number.isFinite(bMs) ? bMs : Number.MAX_SAFE_INTEGER;
      return mult * (aVal - bVal);
    });
  }, [scopedCustomers, scopeUpper, certStatusFilter, certTypeFilter, certSearch, certSortKey, certSortDir]);

  const filteredStateRows = useMemo(() => {
    const q = nexusSearch.trim().toLowerCase();
    const rows = analytics.stateRows.filter((r) => {
      if (scopeUpper !== "ALL" && r.state !== scopeUpper) return false;
      if (nexusTableFilter !== "all" && r.status !== nexusTableFilter) return false;
      if (!q) return true;
      return r.state.toLowerCase().includes(q);
    });
    const mult = nexusSortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (nexusSortKey === "state") return mult * a.state.localeCompare(b.state);
      return mult * (a[nexusSortKey] - b[nexusSortKey]);
    });
  }, [analytics.stateRows, scopeUpper, nexusTableFilter, nexusSearch, nexusSortKey, nexusSortDir]);

  const certTotalPages = Math.max(1, Math.ceil(filteredCertificates.length / PAGE_SIZE));
  const safeCertPage = Math.min(certPage, certTotalPages);
  const pagedCertificates = filteredCertificates.slice((safeCertPage - 1) * PAGE_SIZE, safeCertPage * PAGE_SIZE);

  const nexusTotalPages = Math.max(1, Math.ceil(filteredStateRows.length / PAGE_SIZE));
  const safeNexusPage = Math.min(nexusPage, nexusTotalPages);
  const pagedStateRows = filteredStateRows.slice((safeNexusPage - 1) * PAGE_SIZE, safeNexusPage * PAGE_SIZE);

  const renewalTotalPages = Math.max(1, Math.ceil(filteredRenewals.length / PAGE_SIZE));
  const safeRenewalPage = Math.min(renewalPage, renewalTotalPages);
  const pagedRenewals = filteredRenewals.slice((safeRenewalPage - 1) * PAGE_SIZE, safeRenewalPage * PAGE_SIZE);

  const submitDigestSettings = async (closeModalOnSuccess: boolean) => {
    if (!onSaveDigestSettings || !canEditDigest) return;
    const trimmed = digestEmail.trim();
    if (digestCadence !== "off" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      onToast("Please enter a valid recipient email address for the compliance digest.");
      return;
    }
    setSavingDigest(true);
    try {
      const saved = await onSaveDigestSettings(digestCadence, trimmed);
      if (closeModalOnSuccess && saved !== false) setShowScheduleModal(false);
    } finally {
      setSavingDigest(false);
    }
  };

  return (
    <div className="ecm2-rep-page">
      {/* 1. Compact Header Row */}
      <div className="ecm2-rep-header">
        <div className="ecm2-rep-title-col">
          <h1 className="ecm2-rep-title">Reports &amp; Analytics</h1>
          <p className="ecm2-rep-subtitle">
            See certificate coverage by state, upcoming renewals, and ready-to-export audit summaries.
          </p>
        </div>

        <div className="ecm2-rep-header-acts">
          <div className="ecm2-rep-select-pill">
            <Calendar size={13} color="#556256" />
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as "12m" | "6m" | "3m")}
              aria-label="Analytics timeframe"
            >
              <option value="12m">Last 12 Months</option>
              <option value="6m">Last 6 Months</option>
              <option value="3m">Last 3 Months</option>
            </select>
          </div>

          <div className="ecm2-rep-select-pill">
            <select
              value={compareMode}
              onChange={(e) => setCompareMode(e.target.value as CompareMode)}
              aria-label="Comparison period"
            >
              <option value="prev">vs. Previous Period</option>
              <option value="yoy">Year over Year</option>
              <option value="none">No Comparison</option>
            </select>
          </div>

          <div className="ecm2-rep-select-pill">
            <MapPin size={13} color="#556256" />
            <select
              value={exportStateScope}
              onChange={(e) => {
                const val = e.target.value;
                onChangeExportStateScope(val);
                setSelectedMapState(val === "ALL" ? null : val);
                setNexusSearch("");
                setCertPage(1);
                setNexusPage(1);
                setRenewalPage(1);
              }}
              aria-label="Filter reports by state"
            >
              <option value="ALL">All States ({availableStates.length})</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st} Only
                </option>
              ))}
            </select>
          </div>

          {canExportAudit && (
            <div ref={exportMenuRef} className="ecm2-rep-export-wrap">
              <button
                type="button"
                className="ecm2-rep-export-btn"
                onClick={() => setExportMenuOpen((v) => !v)}
              >
                <Download size={13} />
                <span>Export</span>
                <ChevronDown size={13} />
              </button>

              {exportMenuOpen && (
                <div className="ecm2-rep-export-menu" role="menu">
                  <button type="button" onClick={() => handleExportGoogleSheets()}>
                    <FileSpreadsheet size={13} color="#2c5e3f" />
                    <span>Google Sheets (.xlsx)</span>
                  </button>
                  <button type="button" onClick={() => handleExportCsv()}>
                    <FileText size={13} color="#2c5e3f" />
                    <span>Clean CSV Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onDownloadAuditZip(exportStateScope);
                    }}
                  >
                    <FolderArchive size={13} color="#193b25" />
                    <span>Review Packet ZIP</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Sub-Navigation Tabs */}
      <div className="ecm2-rep-tabs" role="tablist">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "certificates", label: "Certificate Reports" },
            { id: "nexus", label: "Nexus & Registration" },
            { id: "renewals", label: "Renewals" },
            { id: "exports", label: "Audit Exports" },
          ] as { id: ReportsTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            className={`ecm2-rep-tab ${activeTab === t.id ? "is-active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3. OVERVIEW TAB */}
      {activeTab === "overview" && (
        <>
          {scopeUpper !== "ALL" && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="ecm2-rep-pill is-green" style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", fontSize: "12px" }}>
                <MapPin size={12} /> Filtered: {scopeUpper}
                <button
                  type="button"
                  aria-label="Clear state filter"
                  onClick={() => {
                    onChangeExportStateScope("ALL");
                    setSelectedMapState(null);
                  }}
                  style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "inherit", display: "inline-flex", alignItems: "center" }}
                >
                  <X size={12} />
                </button>
              </span>
            </div>
          )}
          {/* 4 KPI Cards */}
          <div className="ecm2-rep-kpi-row">
            <button
              type="button"
              className="ecm2-rep-kpi-card"
              onClick={() => setActiveTab("nexus")}
            >
              <div className="ecm2-rep-kpi-ico">
                <ShieldCheck size={16} />
              </div>
              <div className="ecm2-rep-kpi-body">
                <div className="ecm2-rep-kpi-label">Audit Readiness</div>
                <div className="ecm2-rep-kpi-val">
                  <strong>{analytics.readinessPct}%</strong>
                  <span className="ecm2-rep-pill is-green">
                    {analytics.inNexusValid}/{analytics.inNexusTotal} in-nexus
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className="ecm2-rep-kpi-card"
              onClick={() => setActiveTab("certificates")}
            >
              <div className="ecm2-rep-kpi-ico">
                <FileText size={16} />
              </div>
              <div className="ecm2-rep-kpi-body">
                <div className="ecm2-rep-kpi-label">Certificates on File</div>
                <div className="ecm2-rep-kpi-val">
                  <strong>{analytics.certsOnFile}</strong>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#556256" }}>
                    of {analytics.total}
                  </span>
                  <span className="ecm2-rep-pill is-green">
                    {compareMode === "none"
                      ? `${analytics.total > 0 ? Math.round((analytics.certsOnFile / analytics.total) * 100) : 0}%`
                      : `${analytics.certsDelta >= 0 ? "+" : ""}${analytics.certsDelta} ${analytics.compareSuffix}`}
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className="ecm2-rep-kpi-card is-amber"
              onClick={() => {
                setRenewalFilter("all");
                setActiveTab("renewals");
              }}
            >
              <div className="ecm2-rep-kpi-ico is-amber">
                <Calendar size={16} />
              </div>
              <div className="ecm2-rep-kpi-body">
                <div className="ecm2-rep-kpi-label">90-Day Renewal Queue</div>
                <div className="ecm2-rep-kpi-val">
                  <strong>{analytics.renewalQueue90}</strong>
                  <span className="ecm2-rep-pill is-amber">
                    {analytics.pastDueCount} past due
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className="ecm2-rep-kpi-card"
              onClick={() => setActiveTab("exports")}
            >
              <div className="ecm2-rep-kpi-ico">
                <Mail size={16} />
              </div>
              <div className="ecm2-rep-kpi-body">
                <div className="ecm2-rep-kpi-label">Requests &amp; Reminders</div>
                <div className="ecm2-rep-kpi-val">
                  <strong>{analytics.totalEmails}</strong>
                  <span className="ecm2-rep-pill is-sage">
                    {compareMode === "none"
                      ? `${analytics.emailSuccessPct}% sent`
                      : `${analytics.emailsDelta >= 0 ? "+" : ""}${analytics.emailsDelta} ${analytics.compareSuffix}`}
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Attention Required Strip */}
          <div className="ecm2-rep-attention">
            <div className="ecm2-rep-att-lead">
              <AlertTriangle size={16} color="#c95438" />
              <strong>Attention Required</strong>
            </div>

            <div className="ecm2-rep-att-item">
              <FileText size={14} color="#b43d23" />
              <div>
                <strong>
                  {(() => {
                    const scopedStatesMissing =
                      scopeUpper === "ALL"
                        ? analytics.statesMissing
                        : analytics.stateRows.find((r) => r.state === scopeUpper)?.status === "missing"
                          ? 1
                          : 0;
                    return `${scopedStatesMissing} ${scopedStatesMissing === 1 ? "state" : "states"} with missing certificates`;
                  })()}
                </strong>
                <button
                  type="button"
                  onClick={() => {
                    setNexusTableFilter("missing");
                    setActiveTab("nexus");
                  }}
                >
                  View details <ArrowRight size={11} />
                </button>
              </div>
            </div>

            <div className="ecm2-rep-att-item">
              <Calendar size={14} color="#b43d23" />
              <div>
                <strong>
                  {analytics.pastDueCount} {analytics.pastDueCount === 1 ? "renewal" : "renewals"} past due
                </strong>
                <button
                  type="button"
                  onClick={() => {
                    setRenewalFilter("past_due");
                    setActiveTab("renewals");
                  }}
                >
                  View details <ArrowRight size={11} />
                </button>
              </div>
            </div>

            <div className="ecm2-rep-att-item">
              <Mail size={14} color={analytics.unsentEmailsPct > 0 ? "#b43d23" : "#2c5e3f"} />
              <div>
                <strong>
                  {analytics.totalEmails === 0
                    ? "No reminder requests sent yet"
                    : analytics.unsentEmailsPct === 0
                      ? "All reminder requests sent"
                      : `${analytics.unsentEmailsPct}% of reminder requests not yet sent`}
                </strong>
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateToAlerts) onNavigateToAlerts();
                    else setActiveTab("exports");
                  }}
                >
                  View details <ArrowRight size={11} />
                </button>
              </div>
            </div>
          </div>

          {/* 3-Column Middle Row: U.S. Nexus Map | Certificate Status Donut | Exemption Type Mix */}
          <div className="ecm2-rep-bento">
            {/* Panel 1: U.S. Nexus & Certificate Coverage */}
            <section className="ecm2-rep-panel">
              <div className="ecm2-rep-panel-head">
                <h2>U.S. Nexus &amp; Certificate Coverage</h2>
                <select
                  className="ecm2-rep-head-select"
                  aria-label="Map view mode"
                  value={mapViewMode}
                  onChange={(e) =>
                    setMapViewMode(e.target.value as "state" | "nexus_only")
                  }
                >
                  <option value="state">View by State</option>
                  <option value="nexus_only">Nexus Only</option>
                </select>
              </div>
              <div className="ecm2-rep-map-body">
                <div className="ecm2-rep-map-svg">
                  <UsNexusMap
                    stateData={displayedMapData}
                    selectedState={selectedMapState || (scopeUpper !== "ALL" ? scopeUpper : null)}
                    onSelectState={(code) => {
                      setSelectedMapState(code);
                      setNexusSearch(code);
                      setNexusTableFilter("all");
                      setNexusPage(1);
                      onChangeExportStateScope(code);
                      setActiveTab("nexus");
                    }}
                  />
                </div>
                <div className="ecm2-rep-map-legend">
                  <div className="ecm2-rep-map-cov-label">U.S. Coverage</div>
                  <div className="ecm2-rep-map-cov-num">
                    {analytics.activeStatesCount} states
                  </div>
                  <div className="ecm2-rep-map-items">
                    <button
                      type="button"
                      onClick={() => {
                        setNexusTableFilter("compliant");
                        setActiveTab("nexus");
                      }}
                    >
                      <span className="ecm2-rep-map-item-left">
                        <i style={{ background: "#2c5e3f" }} />
                        <span>Compliant ({analytics.statesCompliant})</span>
                      </span>
                      <span className="ecm2-rep-map-item-pct">{stateCompliantPct}%</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNexusTableFilter("expiring");
                        setActiveTab("nexus");
                      }}
                    >
                      <span className="ecm2-rep-map-item-left">
                        <i style={{ background: "#e8a938" }} />
                        <span>Expiring Soon ({analytics.statesExpiring})</span>
                      </span>
                      <span className="ecm2-rep-map-item-pct">{stateExpiringPct}%</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNexusTableFilter("missing");
                        setActiveTab("nexus");
                      }}
                    >
                      <span className="ecm2-rep-map-item-left">
                        <i style={{ background: "#c95438" }} />
                        <span>Missing ({analytics.statesMissing})</span>
                      </span>
                      <span className="ecm2-rep-map-item-pct">{stateMissingPct}%</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNexusTableFilter("all");
                        setActiveTab("nexus");
                      }}
                    >
                      <span className="ecm2-rep-map-item-left">
                        <i style={{ background: "#d8dbd0" }} />
                        <span>Not in Nexus ({analytics.notInNexusStatesCount})</span>
                      </span>
                      <span className="ecm2-rep-map-item-pct">—</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Panel 2: Certificate Status Donut */}
            <section className="ecm2-rep-panel" style={{ display: "flex", flexDirection: "column" }}>
              <div className="ecm2-rep-panel-head">
                <h2>Certificate Status</h2>
              </div>
              <CertificateStatusDonut
                total={analytics.total}
                segments={analytics.donutSegments}
                onSelectFilter={(statusFilter) => {
                  setCertStatusFilter(statusFilter);
                  setCertPage(1);
                  setActiveTab("certificates");
                }}
              />
            </section>

            {/* Panel 3: Exemption Type Mix */}
            <section className="ecm2-rep-panel ecm2-rep-mix-panel">
              <div className="ecm2-rep-panel-head">
                <h2>Exemption Type Mix</h2>
              </div>
              <div className="ecm2-rep-mix-body">
                {analytics.exemptionBreakdown.length === 0 ? (
                  <div className="ecm2-rep-empty-sm">No customer exemptions recorded yet.</div>
                ) : (
                  analytics.exemptionBreakdown.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className="ecm2-rep-mix-row"
                      onClick={() => {
                        setCertTypeFilter(item.key);
                        setCertStatusFilter("ALL");
                        setCertPage(1);
                        setActiveTab("certificates");
                      }}
                      style={{ width: "100%", background: "none", border: 0, padding: "3px 2px", textAlign: "left", cursor: "pointer" }}
                    >
                      <div className="ecm2-rep-mix-top">
                        <span className="ecm2-rep-mix-lbl" title={item.label}>
                          {item.label}
                        </span>
                        <span className="ecm2-rep-mix-val">
                          <strong>{item.count}</strong> ({item.pct}%)
                        </span>
                      </div>
                      <div className="ecm2-rep-mix-track">
                        <div
                          className="ecm2-rep-mix-fill"
                          style={{ width: `${Math.max(item.pct, item.count > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* 2-Column Trends & Forecast Row */}
          <div className="ecm2-rep-trends-row">
            <CompactActivityTrendChart
              customers={scopedCustomers}
              monthsCount={monthsCount}
              focusSeries={trendFocus}
              onChangeFocus={setTrendFocus}
              compareMode={compareMode}
              scopeUpper={scopeUpper}
            />

            {/* Renewal Forecast Table */}
            <section className="ecm2-rep-panel" style={{ display: "flex", flexDirection: "column" }}>
              <div className="ecm2-rep-panel-head">
                <h2>Renewal Forecast</h2>
                <div className="ecm2-rep-forecast-badges">
                  <span className="ecm2-rep-pill is-green">
                    {analytics.upcomingRenewals} Upcoming
                  </span>
                  <span className="ecm2-rep-pill is-red">
                    {analytics.pastDueCount} Past Due
                  </span>
                </div>
              </div>
              <div className="ecm2-rep-forecast-wrap">
                <table className="ecm2-rep-forecast-table">
                  <thead>
                    <tr>
                      <th>Time to Renewal</th>
                      <th>Certificates</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecastRows.map((row) => (
                      <tr
                        key={row.id}
                        className="ecm2-rep-forecast-row"
                        onClick={() => {
                          setRenewalFilter(row.id);
                          setRenewalPage(1);
                          setActiveTab("renewals");
                        }}
                      >
                        <td>{row.label}</td>
                        <td>
                          <strong>{row.count}</strong>
                        </td>
                        <td>{row.share}%</td>
                      </tr>
                    ))}
                    <tr
                      className="ecm2-rep-forecast-row ecm2-rep-forecast-total"
                      onClick={() => {
                        setRenewalFilter("all");
                        setRenewalPage(1);
                        setActiveTab("renewals");
                      }}
                    >
                      <td>Total (Upcoming)</td>
                      <td>{analytics.upcomingRenewals}</td>
                      <td>{totalUpcomingShare}%</td>
                    </tr>
                    <tr
                      className="ecm2-rep-forecast-row"
                      onClick={() => {
                        setRenewalFilter("past_due");
                        setRenewalPage(1);
                        setActiveTab("renewals");
                      }}
                    >
                      <td style={{ color: "#b43d23", fontWeight: 600 }}>Past Due (Expired)</td>
                      <td style={{ color: "#b43d23" }}>
                        <strong>{analytics.pastDueCount}</strong>
                      </td>
                      <td style={{ color: "#6c796c" }}>—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Detailed Reports Section (Dark Forest-Slate Header Bar + 5 Cards) */}
          <section className="ecm2-rep-library">
            <div className="ecm2-rep-lib-head ecm2-rep-lib-head-dark">
              <h2>Detailed Reports</h2>
              <div className="ecm2-rep-lib-acts">
                <button
                  type="button"
                  className="ecm2-rep-lib-head-btn-dark"
                  onClick={() => setShowSavedModal(true)}
                >
                  <Bookmark size={12} /> Saved Reports
                  {savedReportsList.length > 0 ? ` (${savedReportsList.length})` : ""}
                </button>
                <button
                  type="button"
                  className="ecm2-rep-lib-head-btn-dark"
                  onClick={() => setShowScheduleModal(true)}
                >
                  <Clock size={12} /> Schedule Report
                </button>
              </div>
            </div>

            <div className="ecm2-rep-lib-grid">
              {reportCards.map((rc) => (
                <div key={rc.id} className="ecm2-rep-lib-card">
                  <div className="ecm2-rep-lib-card-top">
                    <span className="ecm2-rep-lib-ico">{rc.icon}</span>
                    <strong>{rc.title}</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: "12px", color: "#465347", lineHeight: 1.4 }}>
                    {rc.desc}
                  </p>
                  <div className="ecm2-rep-lib-lastrun">
                    Last run: {effectiveLastRunMap[rc.id] || "—"}
                  </div>
                  <div className="ecm2-rep-lib-btns">
                    <button
                      type="button"
                      className="ecm2-rep-run-btn"
                      disabled={!canExportAudit}
                      title={!canExportAudit ? "Your role cannot export compliance reports" : undefined}
                      onClick={() => handleRunLibraryReport(rc.id)}
                    >
                      <Play size={10} /> Run Report
                    </button>
                    <button
                      type="button"
                      className="ecm2-rep-view-btn"
                      onClick={() => {
                        if (rc.id === "missing_customers") setCertStatusFilter("missing");
                        else if (rc.id === "exemption_status" || rc.id === "customer_cov") setCertStatusFilter("ALL");
                        else if (rc.id === "renewal_queue") setRenewalFilter("all");
                        else if (rc.id === "nexus_reg") setNexusTableFilter("all");
                        setActiveTab(rc.targetTab);
                      }}
                    >
                      View
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* CERTIFICATE REPORTS TAB */}
      {activeTab === "certificates" && (
        <section className="ecm2-rep-panel">
          <div className="ecm2-rep-panel-head">
            <h2>
              Certificate Reports (
              {certStatusFilter === "ALL" && !certSearch.trim()
                ? `${scopedCustomers.length} accounts`
                : `${filteredCertificates.length} of ${scopedCustomers.length} accounts`}
              )
            </h2>
            <div style={{ display: "inline-flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                <Search size={12} color="#556256" style={{ position: "absolute", left: 9, pointerEvents: "none" }} />
                <input
                  type="search"
                  className="ecm2-rep-head-select"
                  style={{ paddingLeft: 26, minWidth: 185 }}
                  placeholder="Search customer, state, form…"
                  aria-label="Search certificate reports"
                  value={certSearch}
                  onChange={(e) => {
                    setCertSearch(e.target.value);
                    setCertPage(1);
                  }}
                />
              </div>
              <select
                className="ecm2-rep-head-select"
                aria-label="Filter by exemption type"
                value={certTypeFilter}
                onChange={(e) => {
                  setCertTypeFilter(e.target.value);
                  setCertPage(1);
                }}
              >
                <option value="ALL">All Types</option>
                {Object.entries(EXEMPTION_TYPE_LABELS).map(([k, meta]) => (
                  <option key={k} value={k}>{meta.label}</option>
                ))}
              </select>
              <select
                className="ecm2-rep-head-select"
                value={certStatusFilter}
                onChange={(e) => {
                  setCertStatusFilter(e.target.value);
                  setCertPage(1);
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="valid_active">Valid &amp; Expiring Soon</option>
                <option value="valid">Valid Only</option>
                <option value="expiring_soon">Expiring Soon</option>
                <option value="pending_review">Pending Review</option>
                <option value="expired">Expired</option>
                <option value="other_action">Missing &amp; Needs Fix</option>
                <option value="missing">Missing</option>
                <option value="needs_fix">Needs Fix</option>
              </select>
              {canExportAudit && (
                <button
                  type="button"
                  className="ecm2-rep-lib-head-btn"
                  onClick={() => handleExportCsv()}
                >
                  <Download size={12} /> CSV
                </button>
              )}
            </div>
          </div>
          <div className="ecm2-table-wrap">
            {filteredCertificates.length === 0 ? (
              <div className="ecm2-rep-empty-sm">
                No customer accounts match this search or status filter.
              </div>
            ) : (
              <table className="ecm2-table">
                <thead>
                  <tr>
                    {( [
                      ["customer", "Customer"],
                      ["state", "State"],
                      ["type", "Exemption Type"],
                    ] as const ).map(([key, label]) => (
                      <th key={key}>
                        <button
                          type="button"
                          onClick={() => {
                            if (certSortKey === key) setCertSortDir((d) => (d === "asc" ? "desc" : "asc"));
                            else { setCertSortKey(key); setCertSortDir("asc"); }
                          }}
                          style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          {label} <ArrowUpDown size={11} opacity={certSortKey === key ? 1 : 0.4} />
                        </button>
                      </th>
                    ))}
                    <th>Form</th>
                    <th>
                      <button
                        type="button"
                        onClick={() => {
                          if (certSortKey === "expiration") setCertSortDir((d) => (d === "asc" ? "desc" : "asc"));
                          else { setCertSortKey("expiration"); setCertSortDir("asc"); }
                        }}
                        style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        Expiration <ArrowUpDown size={11} opacity={certSortKey === "expiration" ? 1 : 0.4} />
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        onClick={() => {
                          if (certSortKey === "status") setCertSortDir((d) => (d === "asc" ? "desc" : "asc"));
                          else { setCertSortKey("status"); setCertSortDir("asc"); }
                        }}
                        style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        Status <ArrowUpDown size={11} opacity={certSortKey === "status" ? 1 : 0.4} />
                      </button>
                    </th>
                    {onOpenCustomerDrawer && <th style={{ width: "28px" }} aria-label="Open customer" />}
                  </tr>
                </thead>
                <tbody>
                  {pagedCertificates.map((c) => {
                    const st = getScopedCustomerStatus(c, scopeUpper);
                    const certs = scopeUpper === "ALL" ? getCustomerCertificates(c) : getCertsForState(c, scopeUpper);
                    const urgentCert = getScopedUrgentCert(c, scopeUpper);
                    return (
                      <tr
                        key={c.id}
                        className={onOpenCustomerDrawer ? "ecm2-rep-row-clickable" : undefined}
                        style={onOpenCustomerDrawer ? { cursor: "pointer" } : undefined}
                        tabIndex={onOpenCustomerDrawer ? 0 : undefined}
                        onClick={() => onOpenCustomerDrawer?.(c.id, "details")}
                        onKeyDown={(e) => {
                          if (onOpenCustomerDrawer && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            onOpenCustomerDrawer(c.id, "details");
                          }
                        }}
                      >
                        <td>
                          <strong>{c.companyName}</strong>
                          <div style={{ fontSize: "11px", color: "#556256" }}>
                            {c.contactEmail}
                          </div>
                        </td>
                        <td>
                          <span className="ecm2-state-pill">
                            {scopeUpper === "ALL" ? c.stateCode : scopeUpper}
                          </span>
                        </td>
                        <td>
                          {EXEMPTION_TYPE_LABELS[c.exemptionType]?.label || c.exemptionType}
                        </td>
                        <td>
                          {urgentCert?.formNumber || c.expectedForm || "—"}
                          {certs.length > 1 && (
                            <span style={{ marginLeft: 6, fontSize: "11px", color: "#556256", fontWeight: 600 }}>
                              ({certs.length} certs)
                            </span>
                          )}
                        </td>
                        <td>{urgentCert?.expirationDate || "Blanket / None"}</td>
                        <td>
                          <span className={`ecm2-status-pill ${st}`}>
                            {st.replace(/_/g, " ")}
                          </span>
                        </td>
                        {onOpenCustomerDrawer && (
                          <td style={{ textAlign: "right" }}>
                            <ChevronRight size={14} color="#64748b" />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {certTotalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderTop: "1px solid #e4e6dc", fontSize: "12px", color: "#465347" }}>
                <span>Page {safeCertPage} of {certTotalPages} ({filteredCertificates.length} accounts)</span>
                <div style={{ display: "inline-flex", gap: 6 }}>
                  <button type="button" className="ecm2-rep-view-btn" disabled={safeCertPage <= 1} onClick={() => setCertPage((p) => Math.max(1, p - 1))}>Previous</button>
                  <button type="button" className="ecm2-rep-view-btn" disabled={safeCertPage >= certTotalPages} onClick={() => setCertPage((p) => Math.min(certTotalPages, p + 1))}>Next</button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* NEXUS & REGISTRATION TAB */}
      {activeTab === "nexus" && (
        <section className="ecm2-rep-panel">
          <div className="ecm2-rep-panel-head">
            <h2>
              Jurisdiction Performance (
              {nexusTableFilter === "all" && !nexusSearch.trim()
                ? `${analytics.stateRows.length} states`
                : `${filteredStateRows.length} of ${analytics.stateRows.length} states`}
              )
            </h2>
            <div style={{ display: "inline-flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                <Search size={12} color="#556256" style={{ position: "absolute", left: 9, pointerEvents: "none" }} />
                <input
                  type="search"
                  className="ecm2-rep-head-select"
                  style={{ paddingLeft: 26, width: 135 }}
                  placeholder="Filter state (e.g. CA)"
                  aria-label="Filter states"
                  value={nexusSearch}
                  onChange={(e) => {
                    setNexusSearch(e.target.value);
                    setSelectedMapState(null);
                    setNexusPage(1);
                  }}
                />
              </div>
              {(nexusSearch.trim() || selectedMapState) && (
                <button
                  type="button"
                  className="ecm2-rep-view-btn"
                  onClick={() => {
                    setNexusSearch("");
                    setSelectedMapState(null);
                    setNexusPage(1);
                  }}
                >
                  Clear
                </button>
              )}
              <select
                className="ecm2-rep-head-select"
                value={nexusTableFilter}
                onChange={(e) => {
                  setNexusTableFilter(
                    e.target.value as "all" | "missing" | "expiring" | "compliant"
                  );
                  setNexusPage(1);
                }}
              >
                <option value="all">All States</option>
                <option value="missing">Missing Certificates</option>
                <option value="expiring">Expiring Soon</option>
                <option value="compliant">Compliant</option>
              </select>
              {canExportAudit && (
                <button
                  type="button"
                  className="ecm2-rep-lib-head-btn"
                  onClick={() => handleRunLibraryReport("nexus_reg")}
                >
                  <Download size={12} /> Export CSV
                </button>
              )}
            </div>
          </div>
          <div className="ecm2-table-wrap">
            {filteredStateRows.length === 0 ? (
              <div className="ecm2-rep-empty-sm">
                No states match this search or filter.
              </div>
            ) : (
              <table className="ecm2-table">
                <thead>
                  <tr>
                    <th>
                      <button type="button" onClick={() => { if (nexusSortKey === "state") setNexusSortDir((d) => d === "asc" ? "desc" : "asc"); else { setNexusSortKey("state"); setNexusSortDir("asc"); } }} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        State <ArrowUpDown size={11} opacity={nexusSortKey === "state" ? 1 : 0.4} />
                      </button>
                    </th>
                    <th>Nexus</th>
                    {( [
                      ["total", "Accounts"],
                      ["valid", "Valid"],
                      ["expiring", "Expiring"],
                      ["missing", "Missing / Risk"],
                      ["pct", "Compliance"],
                    ] as const ).map(([key, label]) => (
                      <th key={key}>
                        <button type="button" onClick={() => { if (nexusSortKey === key) setNexusSortDir((d) => d === "asc" ? "desc" : "asc"); else { setNexusSortKey(key); setNexusSortDir("desc"); } }} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          {label} <ArrowUpDown size={11} opacity={nexusSortKey === key ? 1 : 0.4} />
                        </button>
                      </th>
                    ))}
                    {canExportAudit && <th style={{ textAlign: "right" }}>Audit ZIP</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagedStateRows.map((r) => (
                    <tr key={r.state}>
                      <td>
                        <span className="ecm2-state-pill">{r.state}</span>
                      </td>
                      <td>{r.inNexus ? "In-Nexus" : "Out-of-Nexus"}</td>
                      <td>
                        <strong>{r.total}</strong>
                      </td>
                      <td style={{ color: "#2c5e3f", fontWeight: 700 }}>{r.valid}</td>
                      <td style={{ color: "#b4690e", fontWeight: 700 }}>{r.expiring}</td>
                      <td style={{ color: "#b43d23", fontWeight: 700 }}>{r.missing}</td>
                      <td>
                        {r.total === 0 ? (
                          <span className="ecm2-rep-pill is-sage">No Customers</span>
                        ) : (
                          <span
                            className={`ecm2-status-pill ${
                              r.pct >= 80 ? "valid" : r.pct >= 50 ? "expiring_soon" : "expired"
                            }`}
                          >
                            {r.pct}%
                          </span>
                        )}
                      </td>
                      {canExportAudit && (
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="ecm2-act-btn"
                            onClick={() => onDownloadAuditZip(r.state)}
                          >
                            <Download size={11} /> ZIP
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {nexusTotalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderTop: "1px solid #e4e6dc", fontSize: "12px", color: "#465347" }}>
                <span>Page {safeNexusPage} of {nexusTotalPages} ({filteredStateRows.length} states)</span>
                <div style={{ display: "inline-flex", gap: 6 }}>
                  <button type="button" className="ecm2-rep-view-btn" disabled={safeNexusPage <= 1} onClick={() => setNexusPage((p) => Math.max(1, p - 1))}>Previous</button>
                  <button type="button" className="ecm2-rep-view-btn" disabled={safeNexusPage >= nexusTotalPages} onClick={() => setNexusPage((p) => Math.min(nexusTotalPages, p + 1))}>Next</button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* RENEWALS TAB */}
      {activeTab === "renewals" && (
        <section className="ecm2-rep-panel">
          <div className="ecm2-rep-panel-head">
            <h2>
              90-Day Renewal Queue ({filteredRenewals.length} accounts · {analytics.pastDueCount} past due)
            </h2>
            <div style={{ display: "inline-flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                <Search size={12} color="#556256" style={{ position: "absolute", left: 9, pointerEvents: "none" }} />
                <input
                  type="search"
                  className="ecm2-rep-head-select"
                  style={{ paddingLeft: 26, minWidth: 175 }}
                  placeholder="Search renewals…"
                  aria-label="Search renewals"
                  value={renewalSearch}
                  onChange={(e) => {
                    setRenewalSearch(e.target.value);
                    setRenewalPage(1);
                  }}
                />
              </div>
              <select
                className="ecm2-rep-head-select"
                value={renewalFilter}
                onChange={(e) => {
                  setRenewalFilter(e.target.value as RenewalWindowFilter);
                  setRenewalPage(1);
                }}
              >
                <option value="all">All Renewals</option>
                <option value="past_due">Past Due</option>
                <option value="0_30">0 – 30 days</option>
                <option value="31_60">31 – 60 days</option>
                <option value="61_90">61 – 90 days</option>
              </select>
              {canExportAudit && (
                <button
                  type="button"
                  className="ecm2-rep-lib-head-btn"
                  onClick={() => handleRunLibraryReport("renewal_queue")}
                >
                  <Download size={12} /> Export Queue CSV
                </button>
              )}
            </div>
          </div>
          <div className="ecm2-table-wrap">
            {filteredRenewals.length === 0 ? (
              <div className="ecm2-rep-empty-sm">
                No expired or expiring certificates match this search or window.
              </div>
            ) : (
              <table className="ecm2-table">
                <thead>
                  <tr>
                    <th>
                      <button type="button" onClick={() => { if (renewalSortKey === "customer") setRenewalSortDir((d) => d === "asc" ? "desc" : "asc"); else { setRenewalSortKey("customer"); setRenewalSortDir("asc"); } }} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        Customer <ArrowUpDown size={11} opacity={renewalSortKey === "customer" ? 1 : 0.4} />
                      </button>
                    </th>
                    <th>
                      <button type="button" onClick={() => { if (renewalSortKey === "state") setRenewalSortDir((d) => d === "asc" ? "desc" : "asc"); else { setRenewalSortKey("state"); setRenewalSortDir("asc"); } }} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        State <ArrowUpDown size={11} opacity={renewalSortKey === "state" ? 1 : 0.4} />
                      </button>
                    </th>
                    <th>Form</th>
                    <th>
                      <button type="button" onClick={() => { if (renewalSortKey === "expiration") setRenewalSortDir((d) => d === "asc" ? "desc" : "asc"); else { setRenewalSortKey("expiration"); setRenewalSortDir("asc"); } }} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        Expiration Date <ArrowUpDown size={11} opacity={renewalSortKey === "expiration" ? 1 : 0.4} />
                      </button>
                    </th>
                    <th>
                      <button type="button" onClick={() => { if (renewalSortKey === "status") setRenewalSortDir((d) => d === "asc" ? "desc" : "asc"); else { setRenewalSortKey("status"); setRenewalSortDir("asc"); } }} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        Status <ArrowUpDown size={11} opacity={renewalSortKey === "status" ? 1 : 0.4} />
                      </button>
                    </th>
                    {onOpenCustomerDrawer && <th style={{ width: "28px" }} aria-label="Open customer" />}
                  </tr>
                </thead>
                <tbody>
                  {pagedRenewals.map((c) => {
                    const st = getScopedCustomerStatus(c, scopeUpper);
                    const urgentCert = getScopedUrgentCert(c, scopeUpper);
                    return (
                      <tr
                        key={c.id}
                        className={onOpenCustomerDrawer ? "ecm2-rep-row-clickable" : undefined}
                        style={onOpenCustomerDrawer ? { cursor: "pointer" } : undefined}
                        tabIndex={onOpenCustomerDrawer ? 0 : undefined}
                        onClick={() => onOpenCustomerDrawer?.(c.id, "details")}
                        onKeyDown={(e) => {
                          if (onOpenCustomerDrawer && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            onOpenCustomerDrawer(c.id, "details");
                          }
                        }}
                      >
                        <td>
                          <strong>{c.companyName}</strong>
                          <div style={{ fontSize: "11px", color: "#556256" }}>
                            {c.contactEmail}
                          </div>
                        </td>
                        <td>
                          <span className="ecm2-state-pill">
                            {scopeUpper === "ALL" ? c.stateCode : scopeUpper}
                          </span>
                        </td>
                        <td>{urgentCert?.formNumber || c.expectedForm || "—"}</td>
                        <td>{urgentCert?.expirationDate || "—"}</td>
                        <td>
                          <span className={`ecm2-status-pill ${st}`}>
                            {st === "expired" ? "Past Due" : st === "expiring_soon" ? "Expiring Soon" : "Upcoming (61–90d)"}
                          </span>
                        </td>
                        {onOpenCustomerDrawer && (
                          <td style={{ textAlign: "right" }}>
                            <ChevronRight size={14} color="#64748b" />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {renewalTotalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderTop: "1px solid #e4e6dc", fontSize: "12px", color: "#465347" }}>
                <span>Page {safeRenewalPage} of {renewalTotalPages} ({filteredRenewals.length} accounts)</span>
                <div style={{ display: "inline-flex", gap: 6 }}>
                  <button type="button" className="ecm2-rep-view-btn" disabled={safeRenewalPage <= 1} onClick={() => setRenewalPage((p) => Math.max(1, p - 1))}>Previous</button>
                  <button type="button" className="ecm2-rep-view-btn" disabled={safeRenewalPage >= renewalTotalPages} onClick={() => setRenewalPage((p) => Math.min(renewalTotalPages, p + 1))}>Next</button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* AUDIT EXPORTS TAB */}
      {activeTab === "exports" && (
        <>
          <section className="ecm2-rep-panel">
            <div className="ecm2-rep-panel-head">
              <h2>Export & Review Center</h2>
              <select
                className="ecm2-rep-head-select"
                value={exportStateScope}
                onChange={(e) => onChangeExportStateScope(e.target.value)}
                aria-label="Export state scope"
              >
                <option value="ALL">All States ({availableStates.length})</option>
                {availableStates.map((st) => (
                  <option key={st} value={st}>
                    {st} Only
                  </option>
                ))}
              </select>
            </div>
            {!canExportAudit && (
              <div
                role="status"
                style={{
                  marginBottom: 14,
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "#f4efe2",
                  border: "1px solid #d9d0b8",
                  color: "#574623",
                  fontSize: "12.5px",
                  fontWeight: 500,
                }}
              >
                Read-only access: your role cannot download or export compliance files. Ask a workspace owner or reviewer to run exports.
              </div>
            )}
            <div className="ecm2-rep-export-grid">
              <div className="ecm2-rep-export-tile">
                <FolderArchive size={20} color="#193b25" />
                <strong>State-Sorted Review ZIP Packet</strong>
                <p style={{ margin: 0, fontSize: "12.5px", color: "#465347" }}>
                  Includes all certificates, summary workbook, and state-ready CSVs.
                </p>
                <button
                  type="button"
                  className="ecm2-rep-run-btn"
                  disabled={!canExportAudit}
                  onClick={() => handleRunLibraryReport("audit_zip", exportStateScope)}
                >
                  <Download size={12} /> Download ZIP
                </button>
              </div>
              <div className="ecm2-rep-export-tile">
                <FileSpreadsheet size={20} color="#2c5e3f" />
                <strong>Google Sheets Workbook (.xlsx)</strong>
                <p style={{ margin: 0, fontSize: "12.5px", color: "#465347" }}>
                  4-tab compliance workbook with summary, customers, states, and audit trail.
                </p>
                <button
                  type="button"
                  className="ecm2-rep-run-btn"
                  disabled={!canExportAudit}
                  onClick={() => handleRunLibraryReport("exemption_status", exportStateScope)}
                >
                  <Download size={12} /> Download Workbook
                </button>
              </div>
              <div className="ecm2-rep-export-tile">
                <FileText size={20} color="#2c5e3f" />
                <strong>Clean Customer CSV</strong>
                <p style={{ margin: 0, fontSize: "12.5px", color: "#465347" }}>
                  Flat spreadsheet of all exemption records filtered by your selected state.
                </p>
                <button
                  type="button"
                  className="ecm2-rep-run-btn"
                  disabled={!canExportAudit}
                  onClick={() => handleRunLibraryReport("customer_cov", exportStateScope)}
                >
                  <Download size={12} /> Download CSV
                </button>
              </div>
            </div>
          </section>

          {/* Scheduled Compliance Digest Card */}
          <section className="ecm2-rep-digest-card">
            <div className="ecm2-rep-digest-head">
              <div>
                <h3>
                  <Clock size={15} color="#2c5e3f" /> Scheduled Compliance Digest
                </h3>
                <p>
                  Get an automatic summary of missing, expiring, and valid certificates sent to your inbox.
                </p>
              </div>
              <span className="ecm2-badge-sage">
                {digestCadence === "off"
                  ? "Paused"
                  : digestCadence === "weekly"
                    ? "Weekly Digest Active"
                    : "Monthly Digest Active"}
              </span>
            </div>
            {isAccountLocked ? (
              <div
                role="status"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  flexWrap: "wrap",
                  marginBottom: "10px",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  background: "#fdf3f1",
                  border: "1px solid #f1c3b7",
                  color: "#9a3412",
                  fontSize: "12px",
                }}
              >
                <span>Account paused — upgrade your plan to change digest schedules. Your existing exports remain available.</span>
                {onOpenBilling && (
                  <button
                    type="button"
                    className="ecm2-rep-run-btn"
                    style={{ height: "28px", padding: "0 10px", fontSize: "11.5px" }}
                    onClick={onOpenBilling}
                  >
                    Upgrade Plan
                  </button>
                )}
              </div>
            ) : !canManageSettings ? (
              <div
                role="status"
                style={{
                  marginBottom: "10px",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  background: "#f4efe2",
                  border: "1px solid #d9d0b8",
                  color: "#574623",
                  fontSize: "12px",
                }}
              >
                Owners &amp; Admins only — contact a workspace admin to change scheduled compliance digest settings.
              </div>
            ) : null}
            <form
              className="ecm2-rep-digest-form"
              onSubmit={async (e) => {
                e.preventDefault();
                await submitDigestSettings(false);
              }}
            >
              <div className="ecm2-rep-digest-field">
                <label htmlFor="ecm-digest-cadence">Delivery Schedule</label>
                <select
                  id="ecm-digest-cadence"
                  value={digestCadence}
                  disabled={!canEditDigest}
                  onChange={(e) =>
                    setDigestCadence(e.target.value as "off" | "weekly" | "monthly")
                  }
                >
                  <option value="off">Off (Manual Exports Only)</option>
                  <option value="weekly">Weekly Summary (Mondays)</option>
                  <option value="monthly">Monthly Summary (1st of Month)</option>
                </select>
              </div>
              <div className="ecm2-rep-digest-field">
                <label htmlFor="ecm-digest-email">Recipient Email</label>
                <input
                  id="ecm-digest-email"
                  type="email"
                  value={digestEmail}
                  disabled={!canEditDigest}
                  placeholder="tax@yourcompany.com"
                  onChange={(e) => setDigestEmail(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="ecm2-rep-run-btn"
                disabled={!canEditDigest || !onSaveDigestSettings || savingDigest}
                style={{ height: "36px", padding: "0 16px" }}
              >
                <Mail size={13} /> {savingDigest ? "Saving..." : "Save Digest Schedule"}
              </button>
            </form>
          </section>
        </>
      )}

      {/* SAVED REPORTS MODAL (Brand Theme + Backend Synced) */}
      {showSavedModal && (
        <div
          className="ecm2-rep-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ecm-saved-reports-title"
          onClick={() => setShowSavedModal(false)}
        >
          <div className="ecm2-rep-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-rep-modal-head">
              <h3 id="ecm-saved-reports-title">
                <Bookmark size={15} color="#2c5e3f" /> Saved Reports
              </h3>
              <button
                type="button"
                className="ecm2-rep-modal-close"
                aria-label="Close saved reports"
                onClick={() => setShowSavedModal(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="ecm2-rep-modal-body">
              {!canExportAudit && savedReportsList.length > 0 && (
                <div
                  role="status"
                  style={{
                    marginBottom: 10,
                    padding: "8px 12px",
                    borderRadius: 8,
                    background: "#f4efe2",
                    border: "1px solid #d9d0b8",
                    color: "#574623",
                    fontSize: "12px",
                  }}
                >
                  Read-only access: your role cannot re-run or delete saved reports.
                </div>
              )}
              {canExportAudit && isAccountLocked && savedReportsList.length > 0 && (
                <div
                  role="status"
                  style={{
                    marginBottom: 10,
                    padding: "8px 12px",
                    borderRadius: 8,
                    background: "#fdf3f1",
                    border: "1px solid #f1c3b7",
                    color: "#9a3412",
                    fontSize: "12px",
                  }}
                >
                  Account paused — you can still re-run and download saved reports, while removing saved history requires an active plan.
                </div>
              )}
              {savedReportsList.length === 0 ? (
                <div className="ecm2-rep-empty-sm">
                  No saved report runs yet. Click Run Report on any card to save and download it.
                </div>
              ) : (
                savedReportsList.map((entry) => (
                  <div key={entry.id} className="ecm2-rep-saved-item">
                    <div className="ecm2-rep-saved-meta">
                      <strong>{entry.title}</strong>
                      <span>
                        {entry.scope === "ALL" ? "All States" : entry.scope} ·{" "}
                        {entry.recordCount} records · {entry.format.toUpperCase()} ·{" "}
                        {new Date(entry.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                    {canExportAudit && (
                      <div className="ecm2-rep-saved-acts">
                        <button
                          type="button"
                          className="ecm2-rep-run-btn"
                          onClick={() => handleRunLibraryReport(entry.reportId, entry.scope)}
                        >
                          <Download size={11} /> Re-run
                        </button>
                        {onSaveSavedReports && !isAccountLocked && (
                          <button
                            type="button"
                            className="ecm2-rep-view-btn"
                            aria-label={`Remove ${entry.title}`}
                            onClick={() => {
                              const next = savedReportsList.filter((item) => item.id !== entry.id);
                              void onSaveSavedReports(next);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SCHEDULE REPORT MODAL (Brand Theme + Backend Synced) */}
      {showScheduleModal && (
        <div
          className="ecm2-rep-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ecm-schedule-report-title"
          onClick={() => setShowScheduleModal(false)}
        >
          <div className="ecm2-rep-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-rep-modal-head">
              <h3 id="ecm-schedule-report-title">
                <Clock size={15} color="#2c5e3f" /> Schedule Compliance Digest
              </h3>
              <button
                type="button"
                className="ecm2-rep-modal-close"
                aria-label="Close schedule modal"
                onClick={() => setShowScheduleModal(false)}
              >
                <X size={15} />
              </button>
            </div>
            <form
              className="ecm2-rep-modal-body"
              onSubmit={async (e) => {
                e.preventDefault();
                await submitDigestSettings(true);
              }}
            >
              <p style={{ margin: 0, fontSize: "13px", color: "#465347", lineHeight: 1.45 }}>
                Send a recurring summary of missing, expiring, and valid certificates to your team inbox.
              </p>
              {isAccountLocked ? (
                <div
                  role="status"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    flexWrap: "wrap",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    background: "#fdf3f1",
                    border: "1px solid #f1c3b7",
                    color: "#9a3412",
                    fontSize: "12px",
                  }}
                >
                  <span>Account paused — upgrade your plan to change digest schedules.</span>
                  {onOpenBilling && (
                    <button
                      type="button"
                      className="ecm2-rep-run-btn"
                      style={{ height: "28px", padding: "0 10px", fontSize: "11.5px" }}
                      onClick={() => {
                        setShowScheduleModal(false);
                        onOpenBilling();
                      }}
                    >
                      Upgrade Plan
                    </button>
                  )}
                </div>
              ) : !canManageSettings ? (
                <div
                  role="status"
                  style={{
                    padding: "8px 12px",
                    borderRadius: "8px",
                    background: "#f4efe2",
                    border: "1px solid #d9d0b8",
                    color: "#574623",
                    fontSize: "12px",
                  }}
                >
                  Owners &amp; Admins only — contact a workspace admin to change scheduled digest settings.
                </div>
              ) : null}
              <div className="ecm2-rep-digest-field">
                <label htmlFor="ecm-modal-digest-cadence">Delivery Schedule</label>
                <select
                  id="ecm-modal-digest-cadence"
                  value={digestCadence}
                  disabled={!canEditDigest}
                  onChange={(e) =>
                    setDigestCadence(e.target.value as "off" | "weekly" | "monthly")
                  }
                >
                  <option value="off">Off (Manual Exports Only)</option>
                  <option value="weekly">Weekly Summary (Mondays)</option>
                  <option value="monthly">Monthly Summary (1st of Month)</option>
                </select>
              </div>
              <div className="ecm2-rep-digest-field">
                <label htmlFor="ecm-modal-digest-email">Recipient Email</label>
                <input
                  id="ecm-modal-digest-email"
                  type="email"
                  value={digestEmail}
                  disabled={!canEditDigest}
                  placeholder="tax@yourcompany.com"
                  onChange={(e) => setDigestEmail(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                <button
                  type="button"
                  className="ecm2-rep-view-btn"
                  onClick={() => setShowScheduleModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ecm2-rep-run-btn"
                  disabled={!canEditDigest || !onSaveDigestSettings || savingDigest}
                >
                  <Mail size={12} /> {savingDigest ? "Saving..." : "Save Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
