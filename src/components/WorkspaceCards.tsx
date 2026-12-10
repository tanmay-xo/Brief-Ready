import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Pin,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  ActiveHighlight,
  Brief,
  Confirmed,
  Deliverable,
  Missing,
  Question,
  Unclear,
} from "../types/brief";

type SectionFilter = "all" | "confirmed" | "unclear" | "missing" | "deliverables" | "questions";

interface WorkspaceCardsProps {
  brief: Brief;
  activeHighlight: ActiveHighlight | null;
  onHighlightHover: (highlight: Omit<ActiveHighlight, "pinned"> | null) => void;
  onHighlightPin: (highlight: Omit<ActiveHighlight, "pinned">) => void;
  onUpdateConfirmed: (id: string, requirement: string) => void;
  onDeleteConfirmed: (id: string) => void;
  onUpdateUnclearClarification: (id: string, clarification: string) => void;
  onResolveMissing: (id: string, answer: string) => void;
  onReopenMissing: (id: string) => void;
  onToggleDeliverableDone: (id: string) => void;
  onUpdateDeliverableLabel: (id: string, label: string) => void;
  onToggleDeliverableStatus: (id: string) => void;
  onAddDeliverable: (label: string) => void;
  onDeleteDeliverable: (id: string) => void;
  onUpdateQuestion: (id: string, text: string) => void;
  onMoveQuestion: (index: number, direction: -1 | 1) => void;
  onDeleteQuestion: (id: string) => void;
  onAddQuestion: (text: string) => void;
  onCopyQuestions: () => void;
}

function EditorialSection({
  index,
  title,
  countLabel,
  statusSummary,
  statusTone,
  headerAction,
  defaultOpen = true,
  children,
}: {
  index: string;
  title: string;
  countLabel: string;
  statusSummary?: string;
  statusTone?: "confirmed" | "unclear" | "missing" | "neutral";
  headerAction?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  const summaryColor =
    statusTone === "confirmed"
      ? "text-[var(--status-confirmed-text)]"
      : statusTone === "unclear"
      ? "text-[var(--status-unclear-text)]"
      : statusTone === "missing"
      ? "text-[var(--status-missing-text)]"
      : "text-[var(--ink-secondary)]";

  return (
    <section className="border-b border-[var(--border-hairline)] last:border-b-0">
      <div className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-[color-mix(in_srgb,var(--soft)_35%,var(--surface))]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
        >
          <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)] shrink-0">
            {index} /
          </span>
          <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--ink-primary)] truncate">
            {title}
          </h3>
          <span className="font-mono-tabular text-xs text-[var(--ink-secondary)] shrink-0">
            ({countLabel})
          </span>
          {open ? (
            <ChevronUp className="w-4 h-4 text-[var(--ink-secondary)] shrink-0 ml-auto sm:ml-1" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--ink-secondary)] shrink-0 ml-auto sm:ml-1" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {statusSummary && (
            <span className={`font-mono-tabular text-[11px] font-bold whitespace-nowrap ${summaryColor}`}>
              {statusSummary}
            </span>
          )}
          {headerAction}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden divide-y divide-[var(--border-soft)] border-t border-[var(--border-soft)]"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function QuoteChip({
  quote,
  verified,
  kind,
  isPinned,
  onPin,
}: {
  quote: string;
  verified: boolean;
  kind: "confirmed" | "unclear";
  isPinned: boolean;
  onPin: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={onPin}
        disabled={!verified}
        title={verified ? "Pin & scroll to quote in Original Request" : "Quote not found verbatim"}
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono-tabular text-left max-w-full transition-colors ${
          verified
            ? kind === "confirmed"
              ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] cursor-pointer hover:brightness-95"
              : "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] cursor-pointer hover:brightness-95"
            : "bg-[var(--status-unverified-bg)] text-[var(--status-unverified-text)] cursor-default"
        }`}
      >
        {verified ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="break-words">Source: &ldquo;{quote}&rdquo;</span>
        {verified && isPinned && <Pin className="w-3 h-3 shrink-0 ml-0.5" aria-hidden="true" />}
      </button>

      {!verified && (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[var(--status-unverified-text)]">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Unverified quote — review manually</span>
        </span>
      )}
    </div>
  );
}

export function WorkspaceCards({
  brief,
  activeHighlight,
  onHighlightHover,
  onHighlightPin,
  onUpdateConfirmed,
  onDeleteConfirmed,
  onUpdateUnclearClarification,
  onResolveMissing,
  onReopenMissing,
  onToggleDeliverableDone,
  onUpdateDeliverableLabel,
  onToggleDeliverableStatus,
  onAddDeliverable,
  onDeleteDeliverable,
  onUpdateQuestion,
  onMoveQuestion,
  onDeleteQuestion,
  onAddQuestion,
  onCopyQuestions,
}: WorkspaceCardsProps) {
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>("all");
  const [newDeliverable, setNewDeliverable] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const [missingDrafts, setMissingDrafts] = useState<Record<string, string>>({});

  const unresolvedTbc = brief.missing.filter((m) => !m.resolved).length;
  const unresolvedUnclear = brief.unclear.filter((u) => !u.clarification.trim()).length;

  const filterTabs: Array<{ id: SectionFilter; label: string; count: number }> = [
    { id: "all", label: "All Sections", count: 5 },
    { id: "confirmed", label: "02 Confirmed", count: brief.confirmed.length },
    { id: "unclear", label: "03 Unclear", count: brief.unclear.length },
    { id: "missing", label: "04 Missing", count: brief.missing.length },
    { id: "deliverables", label: "05 Deliverables", count: brief.deliverables.length },
    { id: "questions", label: "06 Questions", count: brief.questions.length },
  ];

  const showSection = (key: Exclude<SectionFilter, "all">) =>
    sectionFilter === "all" || sectionFilter === key;

  return (
    <div className="editorial-sheet overflow-hidden">
      {/* Animated Hairline Section Navigator */}
      <div
        role="tablist"
        aria-label="Filter audit sections"
        className="px-4 sm:px-6 pt-3 pb-0 border-b border-[var(--border-hairline)] flex flex-wrap items-center gap-4 bg-[var(--surface)]"
      >
        {filterTabs.map((tab) => {
          const active = sectionFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSectionFilter(tab.id)}
              className={`relative pb-3 text-xs font-mono-tabular font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? "text-[var(--accent-cobalt)] font-bold"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {tab.label}
              {tab.id !== "all" ? ` (${tab.count})` : ""}
              {active && (
                <motion.span
                  layoutId="workspaceTabUnderline"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[var(--accent-cobalt)]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 02 / CONFIRMED REQUIREMENTS */}
      {showSection("confirmed") && (
        <EditorialSection
          index="02"
          title="CONFIRMED REQUIREMENTS"
          countLabel={`${brief.confirmed.length}`}
          statusTone="confirmed"
          statusSummary={
            brief.confirmed.length > 0
              ? `${brief.confirmed.filter((c) => c.verified).length} VERIFIED`
              : "0 ITEMS"
          }
        >
          {brief.confirmed.length === 0 ? (
            <div className="p-5 sm:px-6 text-sm text-[var(--ink-secondary)]">
              No unambiguous facts were confirmed in the request yet. Resolve TBC decisions below or
              add manual clarifications.
            </div>
          ) : (
            brief.confirmed.map((item: Confirmed, idx) => {
              const isPinned =
                Boolean(activeHighlight?.pinned) && activeHighlight?.sourceId === item.id;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.025 }}
                  tabIndex={0}
                  onMouseEnter={() => {
                    if (item.verified) {
                      onHighlightHover({
                        quote: item.quote,
                        kind: "confirmed",
                        sourceId: item.id,
                      });
                    }
                  }}
                  onMouseLeave={() => onHighlightHover(null)}
                  onFocus={() => {
                    if (item.verified) {
                      onHighlightHover({
                        quote: item.quote,
                        kind: "confirmed",
                        sourceId: item.id,
                      });
                    }
                  }}
                  onClick={() => {
                    if (item.verified) {
                      onHighlightPin({
                        quote: item.quote,
                        kind: "confirmed",
                        sourceId: item.id,
                      });
                    }
                  }}
                  className={`p-4 sm:px-6 flex flex-col gap-2.5 transition-colors ${
                    isPinned
                      ? "bg-[var(--status-confirmed-bg)]"
                      : "hover:bg-[color-mix(in_srgb,var(--soft)_25%,var(--surface))]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`conf-${item.id}`} className="sr-only">
                      Confirmed requirement
                    </label>
                    <input
                      id={`conf-${item.id}`}
                      type="text"
                      value={item.requirement}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateConfirmed(item.id, e.target.value)}
                      className="w-full py-1 text-sm font-semibold text-[var(--ink-primary)] bg-transparent border-b border-transparent hover:border-[var(--border-hairline)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:px-2 transition-all"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConfirmed(item.id);
                      }}
                      className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--status-missing-text)] cursor-pointer shrink-0"
                      aria-label="Remove confirmed requirement"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div onClick={(e) => e.stopPropagation()}>
                    <QuoteChip
                      quote={item.quote}
                      verified={item.verified}
                      kind="confirmed"
                      isPinned={isPinned}
                      onPin={() =>
                        onHighlightPin({
                          quote: item.quote,
                          kind: "confirmed",
                          sourceId: item.id,
                        })
                      }
                    />
                  </div>
                </motion.div>
              );
            })
          )}
        </EditorialSection>
      )}

      {/* 03 / UNCLEAR WORDING */}
      {showSection("unclear") && (
        <EditorialSection
          index="03"
          title="UNCLEAR WORDING"
          countLabel={`${brief.unclear.length}`}
          statusTone="unclear"
          statusSummary={
            unresolvedUnclear > 0 ? `${unresolvedUnclear} NEEDS CLARITY` : "ALL CLARIFIED"
          }
        >
          {brief.unclear.length === 0 ? (
            <div className="p-5 sm:px-6 text-sm text-[var(--ink-secondary)]">
              No vague or subjective phrases flagged in the raw message.
            </div>
          ) : (
            brief.unclear.map((item: Unclear, idx) => {
              const isPinned =
                Boolean(activeHighlight?.pinned) && activeHighlight?.sourceId === item.id;
              const isClarified = item.clarification.trim().length > 0;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.025 }}
                  tabIndex={0}
                  onMouseEnter={() => {
                    if (item.verified) {
                      onHighlightHover({
                        quote: item.quote,
                        kind: "unclear",
                        sourceId: item.id,
                      });
                    }
                  }}
                  onMouseLeave={() => onHighlightHover(null)}
                  onFocus={() => {
                    if (item.verified) {
                      onHighlightHover({
                        quote: item.quote,
                        kind: "unclear",
                        sourceId: item.id,
                      });
                    }
                  }}
                  onClick={() => {
                    if (item.verified) {
                      onHighlightPin({
                        quote: item.quote,
                        kind: "unclear",
                        sourceId: item.id,
                      });
                    }
                  }}
                  className={`p-4 sm:px-6 flex flex-col gap-3 transition-colors ${
                    isPinned
                      ? "bg-[var(--status-unclear-bg)]"
                      : "hover:bg-[color-mix(in_srgb,var(--soft)_25%,var(--surface))]"
                  }`}
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <QuoteChip
                      quote={item.quote}
                      verified={item.verified}
                      kind="unclear"
                      isPinned={isPinned}
                      onPin={() =>
                        onHighlightPin({
                          quote: item.quote,
                          kind: "unclear",
                          sourceId: item.id,
                        })
                      }
                    />
                    {isClarified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[var(--status-confirmed-text)]">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>CLARIFIED</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div>
                      <span className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] uppercase block">
                        Why it&apos;s ambiguous
                      </span>
                      <p className="text-[var(--ink-primary)] mt-0.5">{item.reason}</p>
                    </div>
                    <div>
                      <span className="font-mono-tabular text-[11px] font-bold text-[var(--status-missing-text)] uppercase block">
                        Risk if unclarified
                      </span>
                      <p className="text-[var(--ink-primary)] mt-0.5">{item.risk}</p>
                    </div>
                  </div>

                  <div onClick={(e) => e.stopPropagation()}>
                    <label
                      htmlFor={`clarify-${item.id}`}
                      className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] block mb-1"
                    >
                      CLARIFICATION
                    </label>
                    <input
                      id={`clarify-${item.id}`}
                      type="text"
                      value={item.clarification}
                      onChange={(e) => onUpdateUnclearClarification(item.id, e.target.value)}
                      placeholder="Enter agreed definition once client confirms..."
                      className="w-full px-3 py-2 text-sm bg-[var(--bg)] border border-[var(--border-hairline)] rounded-lg focus:bg-[var(--surface)] focus:border-[var(--primary)]"
                    />
                  </div>
                </motion.div>
              );
            })
          )}
        </EditorialSection>
      )}

      {/* 04 / MISSING DECISIONS (TBC) */}
      {showSection("missing") && (
        <EditorialSection
          index="04"
          title="MISSING DECISIONS (TBC)"
          countLabel={`${brief.missing.length}`}
          statusTone={unresolvedTbc > 0 ? "missing" : "confirmed"}
          statusSummary={unresolvedTbc > 0 ? `${unresolvedTbc} TBC` : "ALL RESOLVED"}
        >
          {brief.missing.length === 0 ? (
            <div className="p-5 sm:px-6 text-sm text-[var(--ink-secondary)]">
              All 7 baseline scope categories are accounted for.
            </div>
          ) : (
            brief.missing.map((item: Missing) => {
              const draftValue = missingDrafts[item.id] ?? item.answer;
              return (
                <div
                  key={item.id}
                  className={`p-4 sm:px-6 flex flex-col gap-2.5 transition-colors ${
                    item.resolved ? "bg-[var(--status-confirmed-bg)]" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[var(--ink-primary)]">{item.category}</h4>
                    {item.resolved ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-[11px] font-mono-tabular font-bold">
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>CONFIRMED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--status-missing-bg)] text-[var(--status-missing-text)] text-[11px] font-mono-tabular font-bold">
                        <span>TBC</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">{item.prompt}</p>

                  {item.resolved ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <span className="text-sm font-semibold text-[var(--status-confirmed-text)]">
                        → {item.answer}
                      </span>
                      <button
                        type="button"
                        onClick={() => onReopenMissing(item.id)}
                        className="text-xs font-mono-tabular font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = (missingDrafts[item.id] ?? item.answer).trim();
                        if (!val) return;
                        onResolveMissing(item.id, val);
                      }}
                      className="flex flex-col sm:flex-row gap-2"
                    >
                      <label htmlFor={`tbc-${item.id}`} className="sr-only">
                        Resolve {item.category}
                      </label>
                      <input
                        id={`tbc-${item.id}`}
                        type="text"
                        value={draftValue}
                        onChange={(e) =>
                          setMissingDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Enter resolved answer…"
                        className="flex-1 px-3 py-2 text-sm bg-[var(--bg)] border border-[var(--border-hairline)] rounded-lg focus:bg-[var(--surface)] focus:border-[var(--primary)]"
                      />
                      <button
                        type="submit"
                        disabled={!draftValue.trim()}
                        className="editorial-btn-primary px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Resolve
                      </button>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </EditorialSection>
      )}

      {/* 05 / DELIVERABLES CHECKLIST */}
      {showSection("deliverables") && (
        <EditorialSection
          index="05"
          title="DELIVERABLES CHECKLIST"
          countLabel={`${brief.deliverables.filter((d) => d.done).length}/${brief.deliverables.length} DONE`}
          statusTone="neutral"
        >
          {brief.deliverables.length === 0 ? (
            <div className="p-5 sm:px-6 text-sm text-[var(--ink-secondary)]">
              No deliverables added yet. Use the field below to add one.
            </div>
          ) : (
            brief.deliverables.map((del: Deliverable) => (
              <div
                key={del.id}
                className="px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 hover:bg-[color-mix(in_srgb,var(--soft)_25%,var(--surface))] transition-colors"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <input
                    id={`del-check-${del.id}`}
                    type="checkbox"
                    checked={del.done}
                    onChange={() => onToggleDeliverableDone(del.id)}
                    aria-label={`Mark "${del.label}" as complete`}
                    className="w-4 h-4 accent-[var(--primary)] shrink-0 cursor-pointer"
                  />
                  <label htmlFor={`del-input-${del.id}`} className="sr-only">
                    Deliverable label
                  </label>
                  <input
                    id={`del-input-${del.id}`}
                    type="text"
                    value={del.label}
                    onChange={(e) => onUpdateDeliverableLabel(del.id, e.target.value)}
                    className={`flex-1 min-w-0 py-1 text-sm bg-transparent border-b border-transparent hover:border-[var(--border-hairline)] focus:bg-[var(--surface)] focus:px-2 focus:border-[var(--primary)] ${
                      del.done
                        ? "line-through text-[var(--ink-secondary)]"
                        : "text-[var(--ink-primary)] font-medium"
                    }`}
                  />
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-7 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onToggleDeliverableStatus(del.id)}
                    title="Toggle deliverable status between CONFIRMED and TBC CHECKPOINT"
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono-tabular font-bold whitespace-nowrap cursor-pointer ${
                      del.status === "CONFIRMED"
                        ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                        : "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)]"
                    }`}
                  >
                    {del.status === "CONFIRMED" ? "CONFIRMED" : "TBC CHECKPOINT"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDeliverable(del.id)}
                    className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--status-missing-text)] cursor-pointer"
                    aria-label={`Delete deliverable ${del.label}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = newDeliverable.trim();
              if (!val) return;
              onAddDeliverable(val);
              setNewDeliverable("");
            }}
            className="p-4 sm:px-6 flex flex-col sm:flex-row gap-2 bg-[color-mix(in_srgb,var(--soft)_35%,var(--surface))]"
          >
            <label htmlFor="add-deliverable-input" className="sr-only">
              New deliverable label
            </label>
            <input
              id="add-deliverable-input"
              type="text"
              value={newDeliverable}
              onChange={(e) => setNewDeliverable(e.target.value)}
              placeholder="Add a deliverable item..."
              className="flex-1 px-3 py-2 text-sm bg-[var(--surface)] border border-[var(--border-hairline)] rounded-lg focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={!newDeliverable.trim()}
              className="editorial-btn-ghost px-3.5 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Add Deliverable</span>
            </button>
          </form>
        </EditorialSection>
      )}

      {/* 06 / RANKED CLIENT QUESTIONS (5–7) */}
      {showSection("questions") && (
        <EditorialSection
          index="06"
          title="RANKED CLIENT QUESTIONS"
          countLabel={`${brief.questions.length}`}
          statusTone="neutral"
          headerAction={
            <button
              type="button"
              onClick={onCopyQuestions}
              className="text-xs font-mono-tabular font-bold text-[var(--accent-cobalt)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Copy Questions</span>
            </button>
          }
        >
          {brief.questions.length === 0 ? (
            <div className="p-5 sm:px-6 text-sm text-[var(--ink-secondary)]">
              No client questions added yet.
            </div>
          ) : (
            brief.questions.map((q: Question, index: number) => (
              <motion.div
                layout
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                key={q.id}
                className="px-4 sm:px-6 py-3 flex items-start gap-2.5 hover:bg-[color-mix(in_srgb,var(--soft)_25%,var(--surface))] transition-colors"
              >
                <span className="font-mono-tabular text-xs font-bold text-[var(--primary)] pt-1.5 w-7 shrink-0">
                  #{index + 1}
                </span>
                <label htmlFor={`q-${q.id}`} className="sr-only">
                  Question #{index + 1}
                </label>
                <textarea
                  id={`q-${q.id}`}
                  rows={2}
                  value={q.text}
                  onChange={(e) => onUpdateQuestion(q.id, e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-sm text-[var(--ink-primary)] bg-[var(--surface)] border border-[var(--border-hairline)] rounded-lg focus:border-[var(--primary)] resize-y"
                />
                <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0 pt-0.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMoveQuestion(index, -1)}
                    className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-30 cursor-pointer"
                    aria-label={`Move question #${index + 1} up`}
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === brief.questions.length - 1}
                    onClick={() => onMoveQuestion(index, 1)}
                    className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-30 cursor-pointer"
                    aria-label={`Move question #${index + 1} down`}
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(q.id)}
                    className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--status-missing-text)] cursor-pointer"
                    aria-label={`Delete question #${index + 1}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            ))
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = newQuestion.trim();
              if (!val) return;
              onAddQuestion(val);
              setNewQuestion("");
            }}
            className="p-4 sm:px-6 flex flex-col sm:flex-row gap-2 bg-[color-mix(in_srgb,var(--soft)_35%,var(--surface))]"
          >
            <label htmlFor="add-question-input" className="sr-only">
              New client question
            </label>
            <input
              id="add-question-input"
              type="text"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="Add a clarification question for the client..."
              className="flex-1 px-3 py-2 text-sm bg-[var(--surface)] border border-[var(--border-hairline)] rounded-lg focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={!newQuestion.trim()}
              className="editorial-btn-ghost px-3.5 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Add Question</span>
            </button>
          </form>
        </EditorialSection>
      )}
    </div>
  );
}
