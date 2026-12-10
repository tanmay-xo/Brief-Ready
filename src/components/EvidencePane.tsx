import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronDown, ChevronUp, Loader2, Lock, Pin, Plus, X } from "lucide-react";
import { findQuoteRange } from "../lib/quoteVerify";
import type { ActiveHighlight } from "../types/brief";

export const MAX_CHAR_LIMIT = 5_000;

interface EvidencePaneProps {
  draftInput: string;
  onDraftChange: (value: string) => void;
  originalText: string | null;
  replies: string[];
  activeHighlight: ActiveHighlight | null;
  onClearPin: () => void;
  isAnalyzing: boolean;
  isUpdatingReply: boolean;
  inputError: string | null;
  onAnalyze: () => void;
  onSubmitReply: (replyText: string) => Promise<void>;
}

function HighlightedText({
  text,
  highlight,
  markRef,
}: {
  text: string;
  highlight: ActiveHighlight | null;
  markRef?: React.RefObject<HTMLElement | null>;
}) {
  const range = useMemo(() => {
    if (!highlight) return null;
    return findQuoteRange(text, highlight.quote);
  }, [text, highlight]);

  if (!range || !highlight) {
    return <span className="whitespace-pre-wrap break-words">{text}</span>;
  }

  const before = text.slice(0, range.start);
  const match = text.slice(range.start, range.end);
  const after = text.slice(range.end);

  const highlightClasses =
    highlight.kind === "confirmed"
      ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-b-2 border-[var(--status-confirmed-border)] px-0.5 font-medium transition-colors"
      : "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] border-b-2 border-[var(--status-unclear-border)] px-0.5 font-medium transition-colors";

  return (
    <span className="whitespace-pre-wrap break-words">
      {before}
      <mark ref={markRef} className={highlightClasses}>
        {match}
      </mark>
      {after}
    </span>
  );
}

export function EvidencePane({
  draftInput,
  onDraftChange,
  originalText,
  replies,
  activeHighlight,
  onClearPin,
  isAnalyzing,
  isUpdatingReply,
  inputError,
  onAnalyze,
  onSubmitReply,
}: EvidencePaneProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const markRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeHighlight?.pinned && markRef.current) {
      markRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeHighlight]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !isAnalyzing) {
      e.preventDefault();
      onAnalyze();
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyDraft.trim();
    if (!trimmed) {
      setReplyError("Please paste a client reply before updating.");
      return;
    }
    if (trimmed.length > MAX_CHAR_LIMIT) {
      setReplyError(`Reply cannot exceed ${MAX_CHAR_LIMIT.toLocaleString()} characters.`);
      return;
    }
    setReplyError(null);
    await onSubmitReply(trimmed);
    setReplyDraft("");
    setReplyOpen(false);
  };

  const isAnalyzed = originalText !== null;

  return (
    <section
      aria-labelledby="evidence-heading"
      className="editorial-surface p-5 sm:p-6 flex flex-col gap-4 lg:sticky lg:top-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-soft)]">
        <div>
          <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)] block">
            01 / ORIGINAL REQUEST
          </span>
          <h2 id="evidence-heading" className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">
            {isAnalyzed ? "Client Evidence (Read-Only)" : "Paste Raw Client Message"}
          </h2>
        </div>

        {isAnalyzed && (
          <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-[var(--ink-secondary)]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Locked</span>
          </span>
        )}
      </div>

      {!isAnalyzed ? (
        <div className="flex flex-col gap-3">
          <label htmlFor="raw-client-input" className="sr-only">
            Raw client message
          </label>
          <textarea
            id="raw-client-input"
            value={draftInput}
            onChange={(e) => onDraftChange(e.target.value.slice(0, MAX_CHAR_LIMIT))}
            onKeyDown={handleKeyDown}
            rows={9}
            maxLength={MAX_CHAR_LIMIT}
            placeholder="Paste a WhatsApp message, email thread, or Slack note from your client..."
            aria-describedby="char-counter-help"
            className="w-full p-3.5 text-sm leading-relaxed text-[var(--ink-primary)] bg-[var(--bg)] border border-[var(--border-hairline)] rounded-xl resize-y min-h-[200px] focus:bg-[var(--surface)] focus:border-[var(--primary)] transition-colors"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span id="char-counter-help" className="font-mono-tabular text-[var(--ink-secondary)]">
              {draftInput.length.toLocaleString()} / {MAX_CHAR_LIMIT.toLocaleString()} chars · Ctrl+Enter to analyze
            </span>
            {inputError && (
              <span role="alert" className="font-semibold text-[var(--status-missing-text)]">
                {inputError}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onAnalyze}
            className="editorial-btn-primary w-full sm:w-auto px-5 py-3 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>AUDITING REQUIREMENTS...</span>
              </>
            ) : (
              <>
                <span>ANALYZE REQUEST</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <AnimatePresence>
            {activeHighlight?.pinned && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[color-mix(in_srgb,var(--soft)_65%,var(--surface))] text-xs"
              >
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)] truncate">
                  <Pin className="w-3.5 h-3.5 text-[var(--accent-cobalt)] shrink-0" aria-hidden="true" />
                  <span className="truncate">Pinned: &ldquo;{activeHighlight.quote}&rdquo;</span>
                </span>
                <button
                  type="button"
                  onClick={onClearPin}
                  className="text-xs font-semibold text-[var(--accent-cobalt)] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  aria-label="Unpin quote highlight"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unpin</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Untouched Original Message — open reading flow, no inner box border */}
          <div
            aria-label="Original client message evidence"
            className="py-1 text-[15px] leading-[1.75] text-[var(--ink-primary)] max-h-[340px] overflow-y-auto"
          >
            <HighlightedText
              text={originalText}
              highlight={activeHighlight}
              markRef={
                activeHighlight && findQuoteRange(originalText, activeHighlight.quote)
                  ? markRef
                  : undefined
              }
            />
          </div>

          <p className="text-xs text-[var(--ink-secondary)]">
            Hover or focus any card on the right to highlight its source quote. Click to pin &amp; scroll.
          </p>

          {/* Appended Client Replies */}
          {replies.length > 0 && (
            <div className="flex flex-col gap-3 pt-3 border-t border-[var(--border-soft)]">
              <span className="font-mono-tabular text-xs font-bold text-[var(--ink-secondary)]">
                CLIENT FOLLOW-UP REPLIES ({replies.length})
              </span>
              {replies.map((reply, idx) => {
                const matchInReply = activeHighlight
                  ? findQuoteRange(reply, activeHighlight.quote)
                  : null;
                return (
                  <div
                    key={idx}
                    className="pt-2 border-t border-[var(--border-soft)] first:border-t-0 first:pt-0 text-sm leading-relaxed text-[var(--ink-primary)]"
                  >
                    <div className="font-mono-tabular text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                      Reply #{idx + 1}
                    </div>
                    <HighlightedText
                      text={reply}
                      highlight={activeHighlight}
                      markRef={matchInReply ? markRef : undefined}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsible Client Reply Drawer */}
          <div className="pt-3 border-t border-[var(--border-soft)]">
            <button
              type="button"
              aria-expanded={replyOpen}
              onClick={() => setReplyOpen((prev) => !prev)}
              className="w-full py-2 text-xs font-bold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-hover)] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Paste Client Reply to Update Brief</span>
              </span>
              {replyOpen ? (
                <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            <AnimatePresence initial={false}>
              {replyOpen && (
                <motion.form
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleReplySubmit}
                  className="mt-2.5 flex flex-col gap-2.5"
                >
                  <label htmlFor="client-reply-input" className="sr-only">
                    Client follow-up reply
                  </label>
                  <textarea
                    id="client-reply-input"
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value.slice(0, MAX_CHAR_LIMIT))}
                    rows={4}
                    maxLength={MAX_CHAR_LIMIT}
                    placeholder="Paste the client's reply here. Original request stays locked and manual edits are preserved."
                    className="w-full p-3 text-sm bg-[var(--bg)] border border-[var(--border-hairline)] rounded-xl focus:bg-[var(--surface)] focus:border-[var(--primary)] resize-y"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular text-[var(--ink-secondary)]">
                      {replyDraft.length.toLocaleString()} / {MAX_CHAR_LIMIT.toLocaleString()} chars
                    </span>
                    {replyError && (
                      <span role="alert" className="font-semibold text-[var(--status-missing-text)]">
                        {replyError}
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isUpdatingReply}
                    className="editorial-btn-primary px-4 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isUpdatingReply ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>UPDATING BRIEF...</span>
                      </>
                    ) : (
                      <>
                        <span>Update Brief with Reply</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </section>
  );
}
