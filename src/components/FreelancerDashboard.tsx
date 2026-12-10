import { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Loader2 } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { calculateReadiness } from "../lib/readiness";
import type { FreelancerSharedBrief } from "./FreelancerInbox";

type TimeframeKey = "30d" | "90d" | "all";
type LedgerFilter = "all" | "active" | "completed";

interface HistoricalProject {
  id: string;
  title: string;
  client: string;
  monthKey: "Jul" | "Aug" | "Sep" | "Oct" | "Nov" | "Dec";
  dateLabel: string;
  readiness: number;
  value: number;
  status: "completed";
  onTime: boolean;
}

interface LedgerRow {
  id: string;
  title: string;
  client: string;
  dateLabel: string;
  readiness: number;
  value: number;
  status: "active" | "completed";
  isLiveBrief: boolean;
  monthKey: "Jul" | "Aug" | "Sep" | "Oct" | "Nov" | "Dec";
}

const HISTORICAL_PROJECTS: HistoricalProject[] = [
  {
    id: "hist-1",
    title: "Retail Storefront Redesign",
    client: "Northstar Goods",
    monthKey: "Nov",
    dateLabel: "Nov 24, 2026",
    readiness: 94,
    value: 3200,
    status: "completed",
    onTime: true,
  },
  {
    id: "hist-2",
    title: "SaaS Onboarding Flow Audit",
    client: "Kestrel Labs",
    monthKey: "Nov",
    dateLabel: "Nov 6, 2026",
    readiness: 89,
    value: 2450,
    status: "completed",
    onTime: true,
  },
  {
    id: "hist-3",
    title: "Clinic Booking Web Portal",
    client: "Banyan Health",
    monthKey: "Oct",
    dateLabel: "Oct 19, 2026",
    readiness: 96,
    value: 3800,
    status: "completed",
    onTime: true,
  },
  {
    id: "hist-4",
    title: "B2B Pricing Calculator",
    client: "Meridian Supply",
    monthKey: "Sep",
    dateLabel: "Sep 28, 2026",
    readiness: 91,
    value: 2100,
    status: "completed",
    onTime: true,
  },
  {
    id: "hist-5",
    title: "Editorial Portfolio & CMS",
    client: "Verbena Studio",
    monthKey: "Aug",
    dateLabel: "Aug 15, 2026",
    readiness: 88,
    value: 1900,
    status: "completed",
    onTime: false,
  },
  {
    id: "hist-6",
    title: "Creator Waitlist Microsite",
    client: "Alder Collective",
    monthKey: "Jul",
    dateLabel: "Jul 22, 2026",
    readiness: 92,
    value: 1400,
    status: "completed",
    onTime: true,
  },
];

const MONTHS_BY_TIMEFRAME: Record<
  TimeframeKey,
  Array<"Jul" | "Aug" | "Sep" | "Oct" | "Nov" | "Dec">
> = {
  "30d": ["Nov", "Dec"],
  "90d": ["Oct", "Nov", "Dec"],
  all: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

function estimateBriefValue(item: FreelancerSharedBrief): number {
  const deliverablesCount = Math.max(1, item.brief.deliverables.length);
  const confirmedCount = item.brief.confirmed.length;
  const raw = 1800 + deliverablesCount * 250 + confirmedCount * 150;
  return Math.min(4800, Math.max(1800, raw));
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Dec 10, 2026";
  }
}

interface FreelancerDashboardProps {
  briefs: FreelancerSharedBrief[];
  busyBriefId: string | null;
  onOpenBrief: (briefId: string) => void;
  onCompleteBrief: (briefId: string) => Promise<void>;
  onBackToInbox?: () => void;
}

export function FreelancerDashboard({
  briefs,
  busyBriefId,
  onOpenBrief,
  onCompleteBrief,
  onBackToInbox,
}: FreelancerDashboardProps) {
  const { t } = useI18n();
  const [timeframe, setTimeframe] = useState<TimeframeKey>("all");
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("all");
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const visibleMonths = MONTHS_BY_TIMEFRAME[timeframe];

  const {
    totalEarnings,
    pendingEscrow,
    acceptedCount,
    completedCount,
    activeCount,
    avgProjectValue,
    completionRate,
    onTimeRate,
    avgReadiness,
    performanceRating,
    monthlySeries,
    ledgerRows,
  } = useMemo(() => {
    const allowedMonths = new Set(visibleMonths);

    const liveRows: LedgerRow[] = briefs
      .filter(
        (b) =>
          b.stage === "IN_PROGRESS" ||
          b.stage === "DELIVERED" ||
          b.stage === "PROJECT_CLOSED"
      )
      .map((b) => {
        const isDone = b.stage === "DELIVERED" || b.stage === "PROJECT_CLOSED";
        return {
          id: b.id,
          title: b.title,
          client: b.clientLabel,
          dateLabel: formatShortDate(b.sharedAt),
          readiness: calculateReadiness(b.brief).percentage,
          value: estimateBriefValue(b),
          status: isDone ? "completed" : "active",
          isLiveBrief: true,
          monthKey: "Dec",
        };
      });

    const historicalRows: LedgerRow[] = HISTORICAL_PROJECTS.filter((p) =>
      allowedMonths.has(p.monthKey)
    ).map((p) => ({
      id: p.id,
      title: p.title,
      client: p.client,
      dateLabel: p.dateLabel,
      readiness: p.readiness,
      value: p.value,
      status: "completed",
      isLiveBrief: false,
      monthKey: p.monthKey,
    }));

    const combinedRows = [...liveRows, ...historicalRows];

    const completedRows = combinedRows.filter((r) => r.status === "completed");
    const activeRows = combinedRows.filter((r) => r.status === "active");

    const earnings = completedRows.reduce((sum, r) => sum + r.value, 0);
    const pending = activeRows.reduce((sum, r) => sum + r.value, 0);
    const accepted = combinedRows.length;
    const completed = completedRows.length;
    const active = activeRows.length;
    const avgVal = completed > 0 ? Math.round(earnings / completed) : 0;
    const compRate = accepted > 0 ? Math.round((completed / accepted) * 100) : 100;

    const historicalInScope = HISTORICAL_PROJECTS.filter((p) =>
      allowedMonths.has(p.monthKey)
    );
    const onTimeDone =
      historicalInScope.filter((p) => p.onTime).length +
      liveRows.filter((r) => r.status === "completed").length;
    const totalDoneForOnTime = Math.max(1, completed);
    const onTimePct = Math.round((onTimeDone / totalDoneForOnTime) * 100);

    const readinessSum = combinedRows.reduce((sum, r) => sum + r.readiness, 0);
    const avgReadinessPct =
      combinedRows.length > 0 ? Math.round(readinessSum / combinedRows.length) : 92;

    const ratingRaw = Math.min(
      5,
      4.5 + (onTimePct / 100) * 0.25 + (compRate / 100) * 0.15 + (avgReadinessPct / 100) * 0.1
    );
    const rating = ratingRaw.toFixed(1);

    const series = visibleMonths.map((month) => {
      const monthCompleted = completedRows.filter((r) => r.monthKey === month);
      const monthActive = activeRows.filter((r) => r.monthKey === month);
      return {
        month,
        earned: monthCompleted.reduce((sum, r) => sum + r.value, 0),
        pending: monthActive.reduce((sum, r) => sum + r.value, 0),
        completedCount: monthCompleted.length,
        activeCount: monthActive.length,
      };
    });

    return {
      totalEarnings: earnings,
      pendingEscrow: pending,
      acceptedCount: accepted,
      completedCount: completed,
      activeCount: active,
      avgProjectValue: avgVal,
      completionRate: compRate,
      onTimeRate: onTimePct,
      avgReadiness: avgReadinessPct,
      performanceRating: rating,
      monthlySeries: series,
      ledgerRows: combinedRows,
    };
  }, [briefs, visibleMonths]);

  const maxChartValue = useMemo(() => {
    const highest = Math.max(
      1000,
      ...monthlySeries.map((point) => point.earned + point.pending)
    );
    return Math.ceil(highest / 1000) * 1000;
  }, [monthlySeries]);

  const filteredLedgerRows = useMemo(() => {
    if (ledgerFilter === "all") return ledgerRows;
    return ledgerRows.filter((row) => row.status === ledgerFilter);
  }, [ledgerFilter, ledgerRows]);

  const activePoint =
    monthlySeries.find((p) => p.month === hoveredMonth) ??
    monthlySeries[monthlySeries.length - 1];

  return (
    <section
      aria-labelledby="freelancer-dashboard-heading"
      className="flex flex-col gap-6"
    >
      {/* Header Row + Timeframe Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
        <div className="max-w-2xl flex flex-col gap-1.5">
          {onBackToInbox && (
            <button
              type="button"
              onClick={onBackToInbox}
              className="self-start inline-flex items-center gap-1.5 text-xs font-mono-tabular font-bold text-[var(--primary)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("fl.backToBriefs")}</span>
            </button>
          )}
          <p className="text-xs font-medium text-[var(--primary)]">
            {t("dash.eyebrow")}
          </p>
          <h2
            id="freelancer-dashboard-heading"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink)] text-balance"
          >
            {t("dash.heading")}
          </h2>
        </div>

        <div
          role="group"
          aria-label="Dashboard timeframe"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--soft)]/65 border border-[var(--border-soft)]"
        >
          {(
            [
              { key: "30d", label: t("dash.days30") },
              { key: "90d", label: t("dash.days90") },
              { key: "all", label: t("dash.allTime") },
            ] as const
          ).map((option) => {
            const active = timeframe === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setTimeframe(option.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-Column Hairline KPI Strip (Single Elevation, No Nested Cards) */}
      <div className="editorial-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-soft)]">
        <div className="p-5 sm:p-6 flex flex-col gap-1.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            {t("dash.totalEarnings")}
          </span>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
            {formatCurrency(totalEarnings)}
          </div>
          <div className="text-xs text-[var(--ink-secondary)] flex items-center gap-1.5">
            <span className="font-mono-tabular font-semibold text-[var(--status-confirmed-text)]">
              {pendingEscrow > 0
                ? `+${formatCurrency(pendingEscrow)} ${t("dash.activeSuffix")}`
                : t("dash.avgPerProject", { amount: formatCurrency(avgProjectValue) })}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col gap-1.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            {t("dash.projectsAccepted")}
          </span>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
            {acceptedCount}
          </div>
          <div className="text-xs text-[var(--ink-secondary)]">
            <span className="font-mono-tabular font-semibold text-[var(--primary)]">
              {t("dash.inProgress", { count: activeCount })}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{t("dash.inInbox", { count: briefs.length })}</span>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col gap-1.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            {t("dash.projectsCompleted")}
          </span>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
            {completedCount}
          </div>
          <div className="text-xs text-[var(--ink-secondary)]">
            <span className="font-mono-tabular font-semibold text-[var(--status-confirmed-text)]">
              {t("dash.completionRate", { pct: completionRate })}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col gap-1.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            {t("dash.perfRating")}
          </span>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
            {performanceRating}
            <span className="text-sm font-semibold text-[var(--ink-secondary)] ml-1">
              / 5.0
            </span>
          </div>
          <div className="text-xs text-[var(--ink-secondary)]">
            <span className="font-mono-tabular font-semibold text-[var(--status-confirmed-text)]">
              {t("dash.onTime", { pct: onTimeRate })}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{t("dash.zeroDisputes")}</span>
          </div>
        </div>
      </div>

      {/* 2-Column Analytical Split: Earnings Chart (7 cols) + Performance Stats (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Earnings Trajectory */}
        <div className="lg:col-span-7 editorial-sheet p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--ink)]">
                {t("dash.monthlyTitle")}
              </h3>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                {t("dash.monthlySub")}
              </p>
            </div>
            {activePoint && (
              <div className="text-right">
                <div className="text-xs text-[var(--ink-secondary)]">
                  {activePoint.month} 2026 · {activePoint.completedCount} {t("dash.statusCompleted").toLowerCase()}
                  {activePoint.activeCount > 0
                    ? ` · ${activePoint.activeCount} ${t("dash.activeSuffix")}`
                    : ""}
                </div>
                <div className="font-mono-tabular text-sm font-bold text-[var(--primary)]">
                  {formatCurrency(activePoint.earned)}
                  {activePoint.pending > 0 && (
                    <span className="text-[var(--ink-secondary)] font-normal ml-1.5">
                      (+{formatCurrency(activePoint.pending)} {t("dash.activeSuffix")})
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Bar Chart */}
          <div className="flex flex-col gap-3">
            <div
              role="img"
              aria-label={`Monthly earnings chart totaling ${formatCurrency(totalEarnings)}`}
              className="h-48 pt-4 flex items-end gap-3 sm:gap-5 border-b border-[var(--border-soft)]"
            >
              {monthlySeries.map((point) => {
                const earnedHeightPct = Math.round((point.earned / maxChartValue) * 100);
                const pendingHeightPct = Math.round((point.pending / maxChartValue) * 100);
                const isSelected = activePoint?.month === point.month;

                return (
                  <button
                    key={point.month}
                    type="button"
                    onMouseEnter={() => setHoveredMonth(point.month)}
                    onFocus={() => setHoveredMonth(point.month)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="flex-1 h-full flex flex-col justify-end items-center gap-2 group cursor-pointer focus-visible:outline-none"
                  >
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold transition-colors ${
                        isSelected ? "text-[var(--ink)]" : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      {point.earned + point.pending > 0
                        ? formatCurrency(point.earned + point.pending)
                        : "$0"}
                    </span>
                    <div className="w-full max-w-[54px] flex-1 flex flex-col justify-end rounded-t-lg overflow-hidden bg-[var(--bg)] border border-b-0 border-[var(--border-soft)]">
                      {point.pending > 0 && (
                        <div
                          style={{ height: `${Math.max(8, pendingHeightPct)}%` }}
                          className="w-full bg-[var(--soft)] border-b border-[var(--line)] transition-all duration-200"
                          title={`Active in progress: ${formatCurrency(point.pending)}`}
                        />
                      )}
                      {point.earned > 0 && (
                        <div
                          style={{ height: `${Math.max(8, earnedHeightPct)}%` }}
                          className={`w-full transition-colors duration-200 ${
                            isSelected ? "bg-[var(--primary)]" : "bg-[var(--ok)]"
                          }`}
                          title={`Earned: ${formatCurrency(point.earned)}`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 sm:gap-5">
              {monthlySeries.map((point) => (
                <div
                  key={point.month}
                  className={`flex-1 text-center font-mono-tabular text-xs font-semibold ${
                    activePoint?.month === point.month
                      ? "text-[var(--primary)]"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {point.month}
                </div>
              ))}
            </div>
          </div>

          {/* Chart Summary Strip */}
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[var(--border-soft)] text-xs">
            <div>
              <span className="text-[var(--ink-secondary)] block">{t("dash.paidOut")}</span>
              <span className="font-mono-tabular text-sm font-bold text-[var(--ink)] mt-0.5 block">
                {formatCurrency(totalEarnings)}
              </span>
            </div>
            <div>
              <span className="text-[var(--ink-secondary)] block">{t("dash.inEscrow")}</span>
              <span className="font-mono-tabular text-sm font-bold text-[var(--ink)] mt-0.5 block">
                {formatCurrency(pendingEscrow)}
              </span>
            </div>
            <div>
              <span className="text-[var(--ink-secondary)] block">{t("dash.avgBriefValue")}</span>
              <span className="font-mono-tabular text-sm font-bold text-[var(--ink)] mt-0.5 block">
                {formatCurrency(avgProjectValue)}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Performance Statistics */}
        <div className="lg:col-span-5 editorial-sheet p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <h3 className="text-base font-bold text-[var(--ink)]">
              {t("dash.perfStatsTitle")}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {t("dash.perfStatsSub")}
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {[
              {
                label: t("dash.statOnTime"),
                value: `${onTimeRate}%`,
                pct: onTimeRate,
                detail: t("dash.statOnTimeDesc"),
                tone: "bg-[var(--ok)]",
              },
              {
                label: t("dash.statCompletion"),
                value: `${completionRate}%`,
                pct: completionRate,
                detail: t("dash.statCompletionDesc", {
                  done: completedCount,
                  total: acceptedCount,
                }),
                tone: "bg-[var(--primary)]",
              },
              {
                label: t("dash.statReadiness"),
                value: `${avgReadiness}%`,
                pct: avgReadiness,
                detail: t("dash.statReadinessDesc"),
                tone: "bg-[var(--primary)]",
              },
              {
                label: t("dash.statRepeat"),
                value: "94%",
                pct: 94,
                detail: t("dash.statRepeatDesc"),
                tone: "bg-[var(--ok)]",
              },
            ].map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    {stat.label}
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-[var(--ink)]">
                    {stat.value}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={stat.label}
                  aria-valuenow={stat.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 w-full rounded-full bg-[var(--soft)]/70 overflow-hidden"
                >
                  <div
                    style={{ width: `${Math.min(100, Math.max(4, stat.pct))}%` }}
                    className={`h-full rounded-full ${stat.tone} transition-all duration-300`}
                  />
                </div>
                <span className="text-[11px] text-[var(--ink-secondary)]">
                  {stat.detail}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-secondary)]">
            <span>
              {t("dash.avgTurnaround")}{" "}
              <strong className="font-mono-tabular text-[var(--ink)]">
                {t("dash.days11")}
              </strong>
            </span>
            <span>
              {t("dash.scopeDisputes")}{" "}
              <strong className="font-mono-tabular text-[var(--status-confirmed-text)]">
                0%
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* High-Density Accepted & Completed Projects Ledger */}
      <div className="editorial-sheet overflow-hidden">
        <div className="p-5 sm:px-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-soft)]">
          <div>
            <h3 className="text-base font-bold text-[var(--ink)]">
              {t("dash.ledgerTitle")}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {t("dash.ledgerSub")}
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter projects by status"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--soft)]/65 border border-[var(--border-soft)]"
          >
            {(
              [
                { key: "all", label: t("dash.filterAll", { count: ledgerRows.length }) },
                { key: "active", label: t("dash.filterActive", { count: activeCount }) },
                { key: "completed", label: t("dash.filterCompleted", { count: completedCount }) },
              ] as const
            ).map((tab) => {
              const active = ledgerFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setLedgerFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredLedgerRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ink-secondary)]">
            {t("dash.emptyLedger")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-soft)] text-xs font-semibold text-[var(--ink-secondary)] bg-[var(--bg)]/60">
                  <th className="py-3 px-5 sm:px-6">{t("dash.colProject")}</th>
                  <th className="py-3 px-4">{t("dash.colClient")}</th>
                  <th className="py-3 px-4 text-right">{t("dash.colReadiness")}</th>
                  <th className="py-3 px-4">{t("dash.colStatus")}</th>
                  <th className="py-3 px-4 text-right">{t("dash.colValue")}</th>
                  <th className="py-3 px-5 sm:px-6 text-right">{t("dash.colAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)] text-sm">
                {filteredLedgerRows.map((row) => {
                  const isBusy = busyBriefId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[var(--bg)]/65 transition-colors"
                    >
                      <td className="py-3.5 px-5 sm:px-6">
                        <div className="font-semibold text-[var(--ink)]">{row.title}</div>
                        <div className="text-xs text-[var(--ink-secondary)]">
                          {row.dateLabel}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs sm:text-sm text-[var(--ink-secondary)]">
                        {row.client}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-xs sm:text-sm font-semibold text-[var(--ink)]">
                        {row.readiness}%
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            row.status === "completed"
                              ? "text-[var(--status-confirmed-text)]"
                              : "text-[var(--status-unclear-text)]"
                          }`}
                        >
                          {row.status === "completed"
                            ? t("dash.statusCompleted")
                            : t("dash.statusInProgress")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-[var(--ink)]">
                        {formatCurrency(row.value)}
                      </td>
                      <td className="py-3.5 px-5 sm:px-6 text-right">
                        {row.isLiveBrief ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            {row.status === "active" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onCompleteBrief(row.id)}
                                className="editorial-btn-primary px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2
                                    className="w-3.5 h-3.5 animate-spin shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{t("fl.markCompleted")}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenBrief(row.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>{t("dash.viewBrief")}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--ink-secondary)]">
                            {t("dash.paid")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
