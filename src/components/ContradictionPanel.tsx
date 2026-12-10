import { motion } from "motion/react";
import { AlertOctagon, CheckCircle2 } from "lucide-react";
import { detectContradictions } from "../lib/contradictionCheck";
import type { Brief } from "../types/brief";

interface ContradictionPanelProps {
  brief: Brief;
  readinessPercentage: number;
}

export function ContradictionPanel({
  brief,
  readinessPercentage,
}: ContradictionPanelProps) {
  const contradictions = detectContradictions(brief);

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      aria-label="Readiness Score and Contradiction Check"
      className="editorial-sheet px-5 py-4 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-tabular text-[11px] font-bold text-[var(--accent-cobalt)]">
          READINESS SCORE + CONTRADICTION CHECK
        </span>
        <div className="flex items-center gap-2 font-mono-tabular text-xs font-bold">
          <span className="px-3 py-1 rounded-full bg-[var(--soft)] text-[var(--ink)]">
            READINESS {readinessPercentage}%
          </span>
          {contradictions.length === 0 ? (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>0 CONTRADICTIONS</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--status-missing-bg)] text-[var(--status-missing-text)]">
              <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{contradictions.length} CONFLICT(S) FOUND</span>
            </span>
          )}
        </div>
      </div>

      {contradictions.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {contradictions.map((c) => (
            <div
              key={c.id}
              className={`p-3 rounded-xl border text-xs ${
                c.severity === "high"
                  ? "bg-[var(--status-missing-bg)] border-[var(--bad)] text-[var(--status-missing-text)]"
                  : "bg-[var(--status-unclear-bg)] border-[var(--warn)] text-[var(--status-unclear-text)]"
              }`}
            >
              <div className="font-extrabold">{c.title}</div>
              <p className="mt-0.5 opacity-90 leading-relaxed">{c.detail}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[var(--ink-secondary)]">
          No timeline, budget, payment, or platform contradictions detected across your brief.
        </p>
      )}
    </motion.section>
  );
}
