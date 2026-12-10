import { useEffect, useState } from "react";
import { animate, motion } from "motion/react";
import { RotateCcw } from "lucide-react";
import type { ReadinessMetrics } from "../lib/readiness";
import { DEMO_PRESETS, type DemoPreset } from "../lib/presets";

interface ControlStripProps {
  metrics: ReadinessMetrics;
  hasBrief: boolean;
  isAnalyzing: boolean;
  onSelectPreset: (preset: DemoPreset) => void;
  onRequestReset: () => void;
}

function RollingPercentage({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.4,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value]);

  return <span>{display}</span>;
}

function MiniReadinessRing({ percentage }: { percentage: number }) {
  const size = 44;
  const strokeWidth = 4.5;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percentage / 100) * circumference;

  const strokeColor =
    percentage >= 80
      ? "var(--status-confirmed-border)"
      : percentage >= 45
      ? "var(--accent-cobalt)"
      : "var(--status-unclear-border)";

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--soft)"
        strokeWidth={strokeWidth}
      />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        animate={{ strokeDashoffset: dashOffset }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export function ControlStrip({
  metrics,
  hasBrief,
  isAnalyzing,
  onSelectPreset,
  onRequestReset,
}: ControlStripProps) {
  const tbcWord = metrics.unresolvedTbcCount === 1 ? "ITEM" : "ITEMS";
  const pct = hasBrief ? metrics.percentage : 0;

  return (
    <section
      aria-label="Scope readiness and preset controls"
      className="pb-4 border-b border-[var(--border-hairline)]"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Readiness Ring + Meter */}
        <div className="flex items-center gap-3.5 flex-1 min-w-0 max-w-xl">
          <MiniReadinessRing percentage={pct} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <span className="font-mono-tabular text-xs sm:text-sm font-bold tracking-tight text-[var(--ink-primary)]">
                {hasBrief ? (
                  <>
                    SCOPE READINESS: <RollingPercentage value={metrics.percentage} />% —{" "}
                    {metrics.unresolvedTbcCount} TBC {tbcWord}
                  </>
                ) : (
                  "SCOPE READINESS: AWAITING CLIENT REQUEST"
                )}
              </span>
              {hasBrief && metrics.unverifiedCount > 0 && (
                <span className="font-mono-tabular text-xs font-medium text-[var(--status-unverified-text)]">
                  {metrics.unverifiedCount} unverified{" "}
                  {metrics.unverifiedCount === 1 ? "quote" : "quotes"} excluded
                </span>
              )}
            </div>
            <div
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Scope readiness percentage"
              className="w-full h-2 rounded-full bg-[var(--soft)] overflow-hidden"
            >
              <motion.div
                initial={false}
                animate={{ scaleX: pct / 100 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  transformOrigin: "left",
                  backgroundColor:
                    metrics.percentage >= 80
                      ? "var(--status-confirmed-border)"
                      : metrics.percentage >= 45
                      ? "var(--accent-cobalt)"
                      : "var(--status-unclear-border)",
                }}
                className="w-full h-full"
              />
            </div>
          </div>
        </div>

        {/* Streamlined Demo Presets + Reset */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs font-mono-tabular text-[var(--ink-secondary)] mr-1">
            Presets:
          </span>
          {DEMO_PRESETS.map((preset) => (
            <motion.button
              key={preset.id}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              disabled={isAnalyzing}
              onClick={() => onSelectPreset(preset)}
              className="editorial-btn-ghost px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {preset.label}
            </motion.button>
          ))}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={isAnalyzing}
            onClick={onRequestReset}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-[var(--status-missing-text)] hover:bg-[var(--status-missing-bg)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            aria-label="Reset and start a new brief"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Reset / New Brief</span>
          </motion.button>
        </div>
      </div>
    </section>
  );
}
