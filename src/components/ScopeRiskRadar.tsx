import { motion } from "motion/react";
import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { BASELINE_TBC_CATEGORIES } from "../lib/presets";
import type { ReadinessMetrics } from "../lib/readiness";
import type { Brief, ClientSignOff } from "../types/brief";

interface ScopeRiskRadarProps {
  brief: Brief;
  metrics: ReadinessMetrics;
  clientSignOff?: ClientSignOff | null;
}

export function ScopeRiskRadar({ brief, metrics, clientSignOff }: ScopeRiskRadarProps) {
  const unresolvedTbc = brief.missing.filter((m) => !m.resolved).length;
  const unclarified = brief.unclear.filter((u) => !u.clarification.trim()).length;
  const riskPoints = unresolvedTbc * 2 + unclarified * 2 + metrics.unverifiedCount * 3;

  const riskLevel =
    riskPoints === 0
      ? {
          label: "LOW RISK · READY TO BUILD",
          tone: "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]",
          barColor: "var(--ok)",
          icon: ShieldCheck,
        }
      : riskPoints <= 6
      ? {
          label: "MODERATE AMBIGUITY RISK",
          tone: "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)]",
          barColor: "var(--warn)",
          icon: AlertTriangle,
        }
      : {
          label: "HIGH SCOPE CREEP RISK",
          tone: "bg-[var(--status-missing-bg)] text-[var(--status-missing-text)]",
          barColor: "var(--bad)",
          icon: ShieldAlert,
        };

  const RiskIcon = riskLevel.icon;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Scope Risk Radar and 7-Category Coverage"
      className="editorial-sheet px-5 py-4 flex flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="font-mono-tabular text-[11px] font-bold text-[var(--accent-cobalt)]">
            SCOPE RISK RADAR
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono-tabular font-bold ${riskLevel.tone}`}
          >
            <RiskIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{riskLevel.label}</span>
          </span>
        </div>

        {clientSignOff ? (
          <motion.span
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-[11px] font-mono-tabular font-bold"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>SIGNED OFF BY {clientSignOff.signedBy.toUpperCase()}</span>
          </motion.span>
        ) : (
          <span className="font-mono-tabular text-[11px] text-[var(--ink-secondary)]">
            {unresolvedTbc} TBC · {unclarified} unclear left
          </span>
        )}
      </div>

      {/* 7 Baseline Coverage Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {BASELINE_TBC_CATEGORIES.map((base, idx) => {
          const match = brief.missing.find(
            (m) => m.category.toLowerCase() === base.category.toLowerCase()
          );
          const isMissing = Boolean(match && !match.resolved);
          const isResolved = Boolean(match && match.resolved);
          const statusLabel = isMissing ? "TBC" : isResolved ? "RESOLVED" : "IN TEXT";

          return (
            <motion.div
              key={base.category}
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: idx * 0.03 }}
              className={`px-2.5 py-2 rounded-xl border text-left transition-colors ${
                isMissing
                  ? "bg-[var(--status-missing-bg)] border-[color-mix(in_srgb,var(--bad)_35%,transparent)]"
                  : "bg-[var(--status-confirmed-bg)] border-[color-mix(in_srgb,var(--ok)_35%,transparent)]"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-tabular text-[10px] font-bold text-[var(--ink-secondary)]">
                  0{idx + 1}
                </span>
                <span
                  className={`font-mono-tabular text-[9px] font-extrabold ${
                    isMissing
                      ? "text-[var(--status-missing-text)]"
                      : "text-[var(--status-confirmed-text)]"
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
              <div className="text-[11px] font-bold text-[var(--ink-primary)] truncate mt-0.5">
                {base.category.split("/")[0].trim()}
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.section>
  );
}
