import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bot, Check, ChevronRight, SkipForward, Sparkles } from "lucide-react";
import { inferOptionChipsForMissing, inferOptionChipsForUnclear } from "../lib/optionChips";
import type { Brief } from "../types/brief";

interface VagueChatbotProps {
  brief: Brief;
  onAnswerUnclear: (id: string, clarification: string) => void;
  onAnswerMissing: (id: string, answer: string) => void;
  onCompleteOrClose?: () => void;
}

type PromptNode =
  | {
      kind: "unclear";
      id: string;
      badge: string;
      question: string;
      hint: string;
      chips: string[];
      currentAnswer: string;
    }
  | {
      kind: "missing";
      id: string;
      badge: string;
      question: string;
      hint: string;
      chips: string[];
      currentAnswer: string;
    };

export function VagueChatbot({
  brief,
  onAnswerUnclear,
  onAnswerMissing,
  onCompleteOrClose,
}: VagueChatbotProps) {
  const [cursor, setCursor] = useState(0);
  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set());
  const [customDraft, setCustomDraft] = useState("");

  const queue: PromptNode[] = useMemo(() => {
    const nodes: PromptNode[] = [];
    for (const u of brief.unclear) {
      nodes.push({
        kind: "unclear",
        id: u.id,
        badge: `VAGUE PHRASE: "${u.quote}"`,
        question: `What specifically do you mean by "${u.quote}"?`,
        hint: u.risk,
        chips:
          u.optionChips && u.optionChips.length > 0
            ? u.optionChips
            : inferOptionChipsForUnclear(u.quote, u.reason),
        currentAnswer: u.clarification,
      });
    }
    for (const m of brief.missing) {
      nodes.push({
        kind: "missing",
        id: m.id,
        badge: `MISSING: ${m.category.toUpperCase()}`,
        question: m.prompt,
        hint: "Baseline check omitted from initial message.",
        chips:
          m.optionChips && m.optionChips.length > 0
            ? m.optionChips
            : inferOptionChipsForMissing(m.category),
        currentAnswer: m.answer,
      });
    }
    return nodes;
  }, [brief]);

  const answeredCount = queue.filter((q) => q.currentAnswer.trim().length > 0).length;
  const activeIndex = queue.length > 0 ? Math.min(cursor, queue.length - 1) : 0;
  const current = queue[activeIndex] ?? null;

  const advance = () => {
    setCustomDraft("");
    if (cursor + 1 < queue.length) {
      setCursor((c) => c + 1);
    } else if (onCompleteOrClose) {
      onCompleteOrClose();
    }
  };

  const applyAnswer = (value: string) => {
    const clean = value.trim();
    if (!clean || !current) return;
    if (current.kind === "unclear") {
      onAnswerUnclear(current.id, clean);
    } else {
      onAnswerMissing(current.id, clean);
    }
    advance();
  };

  const handleSkip = () => {
    if (!current) return;
    setSkippedIds((prev) => new Set(prev).add(current.id));
    advance();
  };

  if (queue.length === 0) {
    return null;
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      aria-label="AI Clarification Chatbot with Option Chips"
      className="editorial-surface p-5 sm:p-6 bg-[var(--ink)] text-[var(--bg)] border border-[color-mix(in_srgb,var(--line)_28%,transparent)] shadow-[var(--shadow-offset)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[color-mix(in_srgb,var(--line)_25%,transparent)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center">
            <Bot className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <div className="font-mono-tabular text-[11px] font-bold text-[var(--soft)] flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>AI CLARIFICATION CHATBOT</span>
            </div>
            <div className="text-xs text-[var(--ink-muted-dark)]">
              Tap an option chip or type your own — or skip anytime.
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono-tabular text-xs">
          <span className="px-3 py-1 rounded-full bg-[color-mix(in_srgb,var(--surface)_12%,transparent)] text-[var(--bg)]">
            {answeredCount} / {queue.length} answered
          </span>
        </div>
      </div>

      {/* Step dots */}
      <div className="flex flex-wrap items-center gap-1.5 pt-4">
        {queue.map((item, idx) => {
          const isCurrent = idx === activeIndex;
          const isAnswered = item.currentAnswer.trim().length > 0;
          const isSkipped = skippedIds.has(item.id) && !isAnswered;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCursor(idx);
                setCustomDraft(item.currentAnswer);
              }}
              aria-label={`Jump to question ${idx + 1}: ${item.badge}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                isCurrent
                  ? "w-8 bg-[var(--soft)]"
                  : isAnswered
                  ? "w-4 bg-[var(--status-confirmed-on-dark)]"
                  : isSkipped
                  ? "w-3 bg-[color-mix(in_srgb,var(--line)_35%,transparent)]"
                  : "w-3 bg-[color-mix(in_srgb,var(--line)_60%,transparent)] hover:bg-[var(--bg)]"
              }`}
            />
          );
        })}
      </div>

      {current && (
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="pt-4 flex flex-col gap-4"
          >
            <div>
              <span
                className={`inline-block px-3 py-1 rounded-full text-[10px] font-mono-tabular font-bold ${
                  current.kind === "unclear"
                    ? "bg-[color-mix(in_srgb,var(--warn)_24%,var(--ink))] text-[var(--status-unclear-on-dark)]"
                    : "bg-[color-mix(in_srgb,var(--bad)_24%,var(--ink))] text-[var(--status-missing-on-dark)]"
                }`}
              >
                {current.badge}
              </span>
              <h3 className="text-base sm:text-lg font-extrabold text-[var(--bg)] mt-2.5 leading-snug">
                {current.question}
              </h3>
              <p className="text-xs text-[var(--ink-muted-dark)] mt-1">{current.hint}</p>
            </div>

            {/* Option Chips */}
            <div className="flex flex-wrap gap-2">
              {current.chips.map((chip) => {
                const selected = current.currentAnswer.trim() === chip;
                return (
                  <motion.button
                    key={chip}
                    type="button"
                    whileHover={{ y: -1, scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => applyAnswer(chip)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      selected
                        ? "bg-[var(--ok)] text-[var(--on-primary)]"
                        : "bg-[color-mix(in_srgb,var(--surface)_12%,transparent)] hover:bg-[var(--primary)] text-[var(--bg)]"
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{chip}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Custom answer input + Skip */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyAnswer(customDraft);
              }}
              className="flex flex-col sm:flex-row gap-2 pt-1"
            >
              <input
                type="text"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                placeholder={
                  current.currentAnswer
                    ? `Current: ${current.currentAnswer}`
                    : "Or type your own specific answer..."
                }
                className="flex-1 px-4 py-2 text-xs sm:text-sm bg-[color-mix(in_srgb,var(--surface)_10%,transparent)] border border-[color-mix(in_srgb,var(--line)_35%,transparent)] rounded-full text-[var(--bg)] placeholder:text-[color-mix(in_srgb,var(--bg)_55%,transparent)] focus:bg-[color-mix(in_srgb,var(--surface)_16%,transparent)] focus:border-[var(--line)]"
              />
              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  type="submit"
                  disabled={!customDraft.trim()}
                  whileTap={{ scale: 0.96 }}
                  className="px-4 py-2 rounded-full bg-[var(--primary)] hover:brightness-110 disabled:opacity-45 text-[var(--on-primary)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Answer</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={handleSkip}
                  className="px-4 py-2 rounded-full bg-[color-mix(in_srgb,var(--surface)_12%,transparent)] hover:bg-[color-mix(in_srgb,var(--surface)_20%,transparent)] text-[var(--bg)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Skip</span>
                </motion.button>
              </div>
            </form>
          </motion.div>
        </AnimatePresence>
      )}
    </motion.section>
  );
}
