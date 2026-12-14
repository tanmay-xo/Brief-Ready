import { useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  Globe,
  HelpCircle,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type {
  CloudDeliveryStatus,
  CloudSharedBrief,
} from "../lib/cloudBriefSync";
import {
  DEMO_FREELANCERS,
  type BriefDeliveryStatus,
  type DemoFreelancer,
} from "../lib/demoFreelancers";
import { useI18n } from "../lib/i18n";
import { exportBrandedBriefPdf } from "../lib/pdfBriefExport";
import { findQuoteRange } from "../lib/quoteVerify";
import { calculateReadiness } from "../lib/readiness";
import type { Brief, ProjectStage } from "../types/brief";
import { FreelancerDashboard } from "./FreelancerDashboard";
import { LiveCollaborationPanel } from "./LiveCollaborationPanel";

export interface FreelancerSharedBrief {
  id: string;
  title: string;
  clientLabel: string;
  sharedAt: string;
  stage: ProjectStage;
  deliveryStatus?: BriefDeliveryStatus | CloudDeliveryStatus;
  addressedToId?: string;
  addressedToName?: string;
  isDemo: boolean;
  shareCode?: string;
  cloudBrief?: CloudSharedBrief;
  replies: string[];
  brief: Brief;
}

interface FreelancerInboxProps {
  briefs: FreelancerSharedBrief[];
  totalBriefCount?: number;
  busyBriefId: string | null;
  activeView: "inbox" | "dashboard";
  activeFreelancer: DemoFreelancer;
  canSwitchDemoFreelancer?: boolean;
  briefCountsByFreelancer?: Record<string, number>;
  onSwitchDemoFreelancer?: (freelancerId: string) => void;
  onSwitchToClientView?: () => void;
  onChangeView: (view: "inbox" | "dashboard") => void;
  onOpenBriefStatus?: (briefId: string) => void;
  onAcceptBrief: (briefId: string) => Promise<void>;
  onDeclineBrief?: (briefId: string) => Promise<void>;
  onCompleteBrief: (briefId: string) => Promise<void>;
  onAskClientQuestion: (briefId: string, questionText: string) => Promise<void>;
  firebaseUser?: User | null;
  initialOpenBriefId?: string | null;
  onClearInitialOpenBriefId?: () => void;
  pendingShareCode?: string | null;
  isOpeningCode?: boolean;
  codeLookupError?: string | null;
  onOpenBriefByCode?: (rawInput: string) => Promise<void>;
  onSignInGoogle?: () => Promise<User | null>;
  onSignOutGoogle?: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

interface HighlightSpan {
  start: number;
  end: number;
  kind: "confirmed" | "unclear";
  sourceId: string;
}

function buildHighlightSpans(text: string, brief: Brief): HighlightSpan[] {
  const candidates: HighlightSpan[] = [];

  const extractSpans = (item: {
    quote: string;
    start?: number;
    end?: number;
    occurrences?: Array<{ start: number; end: number }>;
  }) => {
    if (Array.isArray(item.occurrences) && item.occurrences.length > 0) {
      const valid = item.occurrences.filter(
        (o) => o.start >= 0 && o.end <= text.length && o.end > o.start
      );
      if (valid.length > 0) return valid;
    }
    if (
      typeof item.start === "number" &&
      typeof item.end === "number" &&
      item.start >= 0 &&
      item.end <= text.length &&
      item.end > item.start
    ) {
      return [{ start: item.start, end: item.end }];
    }
    const range = findQuoteRange(text, item.quote);
    return range ? [range] : [];
  };

  for (const item of brief.unclear) {
    if (!item.verified || !item.quote) continue;
    for (const range of extractSpans(item)) {
      candidates.push({
        start: range.start,
        end: range.end,
        kind: "unclear",
        sourceId: item.id,
      });
    }
  }

  for (const item of brief.confirmed) {
    if (!item.verified || !item.quote) continue;
    for (const range of extractSpans(item)) {
      candidates.push({
        start: range.start,
        end: range.end,
        kind: "confirmed",
        sourceId: item.id,
      });
    }
  }

  candidates.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: HighlightSpan[] = [];
  let cursor = 0;
  for (const span of candidates) {
    if (span.start >= cursor) {
      nonOverlapping.push(span);
      cursor = span.end;
    }
  }
  return nonOverlapping;
}

function HighlightedOriginalMessage({
  text,
  brief,
  activeSourceId,
}: {
  text: string;
  brief: Brief;
  activeSourceId: string | null;
}) {
  const spans = useMemo(() => buildHighlightSpans(text, brief), [text, brief]);

  if (spans.length === 0) {
    return <span className="whitespace-pre-wrap break-words">{text}</span>;
  }

  const parts: Array<{ key: string; content: string; span?: HighlightSpan }> = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      parts.push({
        key: `t-${cursor}`,
        content: text.slice(cursor, span.start),
      });
    }
    parts.push({
      key: `m-${span.sourceId}-${span.start}`,
      content: text.slice(span.start, span.end),
      span,
    });
    cursor = span.end;
  }

  if (cursor < text.length) {
    parts.push({
      key: `t-${cursor}`,
      content: text.slice(cursor),
    });
  }

  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part) => {
        if (!part.span) {
          return <span key={part.key}>{part.content}</span>;
        }
        const isFocused = activeSourceId === part.span.sourceId;
        const baseClasses =
          part.span.kind === "confirmed"
            ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-b-2 border-[var(--status-confirmed-border)]"
            : "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] border-b-2 border-[var(--status-unclear-border)]";

        return (
          <mark
            key={part.key}
            className={`${baseClasses} px-1 py-0.5 rounded-sm font-medium transition-shadow ${
              isFocused ? "ring-2 ring-[var(--primary)] ring-offset-1" : ""
            }`}
          >
            {part.content}
          </mark>
        );
      })}
    </span>
  );
}

function formatSharedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Recently";
  }
}

export function FreelancerInbox({
  briefs,
  totalBriefCount = 0,
  busyBriefId,
  activeView,
  activeFreelancer,
  canSwitchDemoFreelancer = false,
  briefCountsByFreelancer = {},
  onSwitchDemoFreelancer,
  onSwitchToClientView,
  onChangeView,
  onOpenBriefStatus,
  onAcceptBrief,
  onDeclineBrief,
  onCompleteBrief,
  onAskClientQuestion,
  firebaseUser = null,
  initialOpenBriefId = null,
  onClearInitialOpenBriefId,
  pendingShareCode = null,
  isOpeningCode = false,
  codeLookupError = null,
  onOpenBriefByCode,
  onSignInGoogle,
  onSignOutGoogle,
  onNotify,
}: FreelancerInboxProps) {
  const { t, translatePhrase } = useI18n();
  const [selectedBriefId, setSelectedBriefId] = useState<string | null>(null);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [questionDraft, setQuestionDraft] = useState("");
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [pdfExported, setPdfExported] = useState(false);
  const [codeInput, setCodeInput] = useState<string>(() => pendingShareCode ?? "");

  useEffect(() => {
    if (pendingShareCode) {
      setCodeInput(pendingShareCode);
    }
  }, [pendingShareCode]);

  useEffect(() => {
    if (!initialOpenBriefId) return;
    if (briefs.some((item) => item.id === initialOpenBriefId)) {
      onChangeView("inbox");
      setSelectedBriefId(initialOpenBriefId);
      setActiveSourceId(null);
      setAskOpen(false);
      onClearInitialOpenBriefId?.();
    }
  }, [initialOpenBriefId, briefs, onChangeView, onClearInitialOpenBriefId]);

  useEffect(() => {
    if (activeView === "dashboard") {
      setSelectedBriefId(null);
      setActiveSourceId(null);
      setAskOpen(false);
    }
  }, [activeView]);

  // Clear open brief if switched to a different demo freelancer (unless viewing a cloud-synced brief)
  useEffect(() => {
    setSelectedBriefId((current) => {
      const match = briefs.find((b) => b.id === current);
      return match?.cloudBrief ? current : null;
    });
    setActiveSourceId(null);
    setAskOpen(false);
  }, [activeFreelancer.id]);

  const selectedItem = useMemo(
    () => briefs.find((item) => item.id === selectedBriefId) ?? null,
    [briefs, selectedBriefId]
  );

  const selectedMetrics = useMemo(
    () => (selectedItem ? calculateReadiness(selectedItem.brief) : null),
    [selectedItem]
  );

  const handleOpenBrief = (id: string) => {
    onChangeView("inbox");
    setSelectedBriefId(id);
    setActiveSourceId(null);
    setAskOpen(false);
    setQuestionDraft("");
    setQuestionError(null);
    onOpenBriefStatus?.(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToList = () => {
    setSelectedBriefId(null);
    setActiveSourceId(null);
    setAskOpen(false);
    setQuestionDraft("");
    setQuestionError(null);
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const trimmed = questionDraft.trim();
    if (!trimmed) {
      setQuestionError(t("fl.askErr"));
      return;
    }
    setQuestionError(null);
    await onAskClientQuestion(selectedItem.id, trimmed);
    setQuestionDraft("");
    setAskOpen(false);
  };

  // --- READ-ONLY BRIEF DETAIL VIEW ---
  if (selectedItem && selectedMetrics) {
    const { brief } = selectedItem;
    const isCompleted =
      selectedItem.stage === "DELIVERED" || selectedItem.stage === "PROJECT_CLOSED";
    const isDeclined = selectedItem.deliveryStatus === "Declined";
    const isAccepted =
      !isDeclined &&
      (selectedItem.deliveryStatus === "Accepted" ||
        selectedItem.stage === "IN_PROGRESS" ||
        isCompleted);
    const isBusy = busyBriefId === selectedItem.id;

    return (
      <div className="flex flex-col gap-6">
        {/* Top Navigation + Freelancer Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div className="flex flex-col gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handleBackToList}
              className="self-start inline-flex items-center gap-1.5 text-xs font-mono-tabular font-bold text-[var(--primary)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("fl.backToBriefs")}</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
                {selectedItem.title}
              </h2>
              {selectedItem.shareCode && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] font-mono-tabular text-[11px] font-bold">
                  <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>
                    {t("live.liveSyncBadge")} · {selectedItem.shareCode}
                  </span>
                </span>
              )}
              <span className="text-xs font-mono-tabular font-semibold text-[var(--ink-secondary)]">
                {t("fl.readOnly")}
                {isCompleted
                  ? ` · ${t("fl.completed")}`
                  : isDeclined
                  ? ` · ${t("client.statusDeclined")}`
                  : isAccepted
                  ? ` · ${t("client.statusAccepted")}`
                  : selectedItem.deliveryStatus
                  ? ` · ${translatePhrase(selectedItem.deliveryStatus)}`
                  : ""}
              </span>
            </div>
            <p className="text-xs font-mono-tabular text-[var(--ink-secondary)]">
              {t("fl.addressedTo", {
                to: selectedItem.addressedToName ?? activeFreelancer.name,
                by: selectedItem.clientLabel,
                date: formatSharedDate(selectedItem.sharedAt),
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!(selectedItem.cloudBrief && firebaseUser) && (
              <>
                <button
                  type="button"
                  disabled={isCompleted || isBusy}
                  onClick={() =>
                    isAccepted
                      ? onCompleteBrief(selectedItem.id)
                      : onAcceptBrief(selectedItem.id)
                  }
                  className="editorial-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isCompleted
                      ? t("fl.projectCompleted")
                      : isAccepted
                      ? t("fl.markCompleted")
                      : t("fl.acceptBrief")}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setAskOpen((prev) => !prev);
                    setQuestionError(null);
                  }}
                  className="editorial-btn-ghost px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("fl.askQuestion")}</span>
                </button>
              </>
            )}

            <button
              type="button"
              title={t("pdf.exportTitle")}
              onClick={() => {
                exportBrandedBriefPdf({
                  brief: selectedItem.brief,
                  projectTitle: selectedItem.title,
                  clientName: selectedItem.clientLabel,
                  freelancerName:
                    selectedItem.addressedToName ?? activeFreelancer.name,
                  deliveryStatus:
                    selectedItem.cloudBrief?.deliveryStatus ??
                    (isCompleted
                      ? "Completed"
                      : isDeclined
                      ? "Declined"
                      : isAccepted
                      ? "Accepted"
                      : selectedItem.deliveryStatus ?? "Viewed"),
                  sentAt: selectedItem.sharedAt,
                  acceptedAt: isAccepted ? new Date().toISOString() : undefined,
                  freelancerQuestions: selectedItem.replies.map((text) => ({
                    text,
                  })),
                });
                setPdfExported(true);
                window.setTimeout(() => setPdfExported(false), 2400);
              }}
              className="editorial-btn-ghost px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {pdfExported ? (
                <Check
                  className="w-4 h-4 text-[var(--status-confirmed-text)] shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Download
                  className="w-4 h-4 text-[var(--primary)] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>{pdfExported ? t("pdf.exported") : t("pdf.exportBtn")}</span>
            </button>

            {!(selectedItem.cloudBrief && firebaseUser) &&
              !isAccepted &&
              !isDeclined &&
              onDeclineBrief && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onDeclineBrief(selectedItem.id)}
                  className="px-4 py-2.5 rounded-full border border-[var(--status-missing-border)] text-[var(--status-missing-text)] hover:bg-[var(--status-missing-bg)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("fl.decline")}</span>
                </button>
              )}
          </div>
        </div>

        {/* Real-Time Cross-Device Collaboration Panel (Stage Sync, Change Requests, Follow-Up Q&A) */}
        {selectedItem.cloudBrief && firebaseUser && (
          <LiveCollaborationPanel
            cloudBrief={selectedItem.cloudBrief}
            role="freelancer"
            user={firebaseUser}
            onNotify={onNotify}
          />
        )}

        {/* Inline "Ask client a question" Composer (local demo briefs) */}
        <AnimatePresence initial={false}>
          {askOpen && !(selectedItem.cloudBrief && firebaseUser) && (
            <motion.form
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              onSubmit={handleSubmitQuestion}
              className="editorial-surface p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="freelancer-client-question"
                  className="font-mono-tabular text-xs font-bold text-[var(--primary)]"
                >
                  {t("fl.askTitle")}
                </label>
                <button
                  type="button"
                  onClick={() => setAskOpen(false)}
                  aria-label={t("lang.close")}
                  className="text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <textarea
                id="freelancer-client-question"
                rows={3}
                maxLength={500}
                value={questionDraft}
                onChange={(e) => {
                  setQuestionDraft(e.target.value);
                  if (questionError) setQuestionError(null);
                }}
                placeholder={t("fl.askPlaceholder")}
                className="w-full p-3 text-sm bg-[var(--bg)] border border-[var(--line)] rounded-xl text-[var(--ink)] focus:bg-[var(--surface)] focus:border-[var(--primary)] resize-y"
              />
              {questionError && (
                <p role="alert" className="text-xs font-semibold text-[var(--status-missing-text)]">
                  {questionError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAskOpen(false)}
                  className="editorial-btn-ghost px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  {t("confirm.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="editorial-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t("fl.sendQuestion")}</span>
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Readiness Score Summary Bar (Read-Only) */}
        <section
          aria-label={t("fl.readinessScore")}
          className="editorial-sheet p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex flex-col gap-1.5 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono-tabular text-xs font-bold text-[var(--primary)]">
                {t("fl.readinessScore")}
              </span>
              <span className="font-mono-tabular text-2xl font-extrabold text-[var(--ink)]">
                {selectedMetrics.percentage}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={selectedMetrics.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full rounded-full bg-[var(--soft)] overflow-hidden"
            >
              <div
                style={{ width: `${selectedMetrics.percentage}%` }}
                className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 sm:border-l sm:border-[var(--border-hairline)] sm:pl-5 shrink-0 text-center sm:text-left">
            <div>
              <div className="font-mono-tabular text-[10px] font-bold text-[var(--status-confirmed-text)]">
                {t("fl.confirmedCap")}
              </div>
              <div className="font-mono-tabular text-lg font-extrabold text-[var(--ink)]">
                {brief.confirmed.length}
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-[10px] font-bold text-[var(--status-unclear-text)]">
                {t("fl.unclearCap")}
              </div>
              <div className="font-mono-tabular text-lg font-extrabold text-[var(--ink)]">
                {brief.unclear.length}
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-[10px] font-bold text-[var(--status-missing-text)]">
                {t("fl.missingCap")}
              </div>
              <div className="font-mono-tabular text-lg font-extrabold text-[var(--ink)]">
                {brief.missing.length}
              </div>
            </div>
          </div>
        </section>

        {/* Two-Column Read-Only Layout: Highlighted Original Message (Left) | Confirmed / Unclear / Missing / Open Questions (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,42%)_minmax(0,58%)] gap-6 items-start">
          {/* Left: Client's Original Message with Highlights (Read-Only) */}
          <section
            aria-labelledby="freelancer-original-heading"
            className="editorial-surface p-5 sm:p-6 flex flex-col gap-4 lg:sticky lg:top-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-soft)]">
              <div>
                <span className="font-mono-tabular text-xs font-bold text-[var(--primary)] block">
                  {t("fl.clientOrigCap")}
                </span>
                <h3
                  id="freelancer-original-heading"
                  className="text-base font-extrabold text-[var(--ink)] mt-0.5"
                >
                  {t("fl.highlightedEvidence")}
                </h3>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono-tabular">
                <span className="px-2 py-0.5 rounded bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] font-semibold">
                  {t("client.confirmed")}
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] font-semibold">
                  {t("fl.unclearCap")}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-sm sm:text-base leading-relaxed text-[var(--ink)]">
              <HighlightedOriginalMessage
                text={brief.original}
                brief={brief}
                activeSourceId={activeSourceId}
              />
            </div>

            {selectedItem.replies.length > 0 && (
              <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border-soft)]">
                <span className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)]">
                  {t("fl.clientReplies", { count: selectedItem.replies.length })}
                </span>
                {selectedItem.replies.map((reply, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-xs sm:text-sm text-[var(--ink)] leading-relaxed"
                  >
                    <HighlightedOriginalMessage
                      text={reply}
                      brief={brief}
                      activeSourceId={activeSourceId}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right: Confirmed / Unclear / Missing Lists + Open Questions (Read-Only) */}
          <div className="flex flex-col gap-5">
            {/* Confirmed List */}
            <section
              aria-labelledby="freelancer-confirmed-heading"
              className="editorial-sheet p-5 sm:p-6 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-soft)]">
                <h3
                  id="freelancer-confirmed-heading"
                  className="font-mono-tabular text-xs font-bold text-[var(--status-confirmed-text)] inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("fl.confirmedReqs", { count: brief.confirmed.length })}</span>
                </h3>
              </div>

              {brief.confirmed.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  {t("fl.noConfirmedReqs")}
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {brief.confirmed.map((item) => (
                    <li
                      key={item.id}
                      onMouseEnter={() => setActiveSourceId(item.id)}
                      onMouseLeave={() => setActiveSourceId(null)}
                      className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] flex flex-col gap-1.5 transition-colors hover:border-[var(--status-confirmed-border)]"
                    >
                      <div className="text-sm font-bold text-[var(--ink)]">{item.requirement}</div>
                      <div className="inline-flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] font-semibold">
                          &ldquo;{item.quote}&rdquo;
                        </span>
                        {!item.verified && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--status-unverified-bg)] text-[var(--status-unverified-text)] font-semibold">
                            {t("fl.unverifiedQuote")}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Unclear List */}
            <section
              aria-labelledby="freelancer-unclear-heading"
              className="editorial-sheet p-5 sm:p-6 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-soft)]">
                <h3
                  id="freelancer-unclear-heading"
                  className="font-mono-tabular text-xs font-bold text-[var(--status-unclear-text)] inline-flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("fl.unclearWording", { count: brief.unclear.length })}</span>
                </h3>
              </div>

              {brief.unclear.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  {t("fl.noUnclearWording")}
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {brief.unclear.map((item) => (
                    <li
                      key={item.id}
                      onMouseEnter={() => setActiveSourceId(item.id)}
                      onMouseLeave={() => setActiveSourceId(null)}
                      className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] flex flex-col gap-1.5 transition-colors hover:border-[var(--status-unclear-border)]"
                    >
                      <div className="inline-flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] font-mono-tabular text-xs font-bold">
                          &ldquo;{item.quote}&rdquo;
                        </span>
                        {!item.verified && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--status-unverified-bg)] text-[var(--status-unverified-text)] font-mono-tabular text-[11px] font-semibold">
                            {t("fl.unverifiedQuote")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--ink)]">{item.reason}</p>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        <span className="font-mono-tabular font-bold text-[var(--status-missing-text)]">
                          {t("fl.riskPrefix")}{" "}
                        </span>
                        {item.risk}
                      </p>
                      {item.clarification.trim() && (
                        <div className="mt-1 px-3 py-2 rounded-lg bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-xs font-semibold">
                          {t("fl.clientClarification")} {item.clarification}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Missing (TBC) List */}
            <section
              aria-labelledby="freelancer-missing-heading"
              className="editorial-sheet p-5 sm:p-6 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-soft)]">
                <h3
                  id="freelancer-missing-heading"
                  className="font-mono-tabular text-xs font-bold text-[var(--status-missing-text)]"
                >
                  {t("fl.missingDecisions", { count: brief.missing.length })}
                </h3>
              </div>

              {brief.missing.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  {t("fl.allBaselineCovered")}
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {brief.missing.map((item) => (
                    <li
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] flex flex-col gap-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[var(--ink)]">{item.category}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono-tabular text-[11px] font-bold ${
                            item.resolved
                              ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                              : "bg-[var(--status-missing-bg)] text-[var(--status-missing-text)]"
                          }`}
                        >
                          {item.resolved ? t("fl.resolvedCap") : t("fl.missingCap")}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {item.prompt}
                      </p>
                      {item.resolved && item.answer.trim() && (
                        <div className="mt-1 px-3 py-2 rounded-lg bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-xs font-semibold">
                          {t("fl.clientAnswer")} {item.answer}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Open Questions for the Client (Read-Only) */}
            <section
              aria-labelledby="freelancer-questions-heading"
              className="editorial-sheet p-5 sm:p-6 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-soft)]">
                <h3
                  id="freelancer-questions-heading"
                  className="font-mono-tabular text-xs font-bold text-[var(--primary)] inline-flex items-center gap-1.5"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("fl.openQuestions", { count: brief.questions.length })}</span>
                </h3>
              </div>

              {brief.questions.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  {t("fl.noOpenQuestions")}
                </p>
              ) : (
                <ol className="flex flex-col gap-2.5">
                  {brief.questions.map((q, idx) => (
                    <li
                      key={q.id}
                      className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] flex items-start gap-3 text-sm text-[var(--ink)]"
                    >
                      <span className="font-mono-tabular text-xs font-bold text-[var(--primary)] shrink-0 mt-0.5">
                        Q{idx + 1}
                      </span>
                      <span className="leading-relaxed">{q.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  // --- ON-DEMAND FREELANCER DASHBOARD VIEW (OPENS ONLY WHEN CLICKED) ---
  if (activeView === "dashboard") {
    return (
      <FreelancerDashboard
        briefs={briefs}
        busyBriefId={busyBriefId}
        onOpenBrief={handleOpenBrief}
        onCompleteBrief={onCompleteBrief}
        onBackToInbox={() => {
          onChangeView("inbox");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    );
  }

  // --- DEFAULT VIEW: SHARED BRIEFS INBOX LIST ---
  return (
    <section aria-labelledby="freelancer-inbox-heading" className="flex flex-col gap-6">
      <div className="pb-4 border-b border-[var(--border-hairline)] flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--primary)]">
            {t("fl.inboxEyebrow", { name: activeFreelancer.name })} ({activeFreelancer.skills.join(", ")})
          </p>
          <h2
            id="freelancer-inbox-heading"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-1"
          >
            {t("fl.inboxHeading", { name: activeFreelancer.name })}
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            {t("fl.inboxSub", { name: activeFreelancer.name })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="font-mono-tabular text-xs font-semibold text-[var(--ink-secondary)]">
            {briefs.length === 1
              ? t("fl.briefCountSingle", { count: briefs.length })
              : t("fl.briefCountPlural", { count: briefs.length })}
          </span>
          <button
            type="button"
            onClick={() => {
              onChangeView("dashboard");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="editorial-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t("fl.openDashboard")}</span>
          </button>
        </div>
      </div>

      {/* Cross-Device Access Code / Share Link Opener */}
      {onOpenBriefByCode && (
        <section
          aria-label={t("live.openByCodeTitle")}
          className="editorial-surface p-4 sm:p-5 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--status-confirmed-bg)] text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)]">
                  {t("live.openByCodeTitle")}
                </h3>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  {t("live.openByCodeDesc")}
                </p>
              </div>
            </div>

            {firebaseUser ? (
              <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[var(--ink-secondary)] shrink-0">
                <span className="px-2.5 py-1 rounded-full bg-[var(--bg)] border border-[var(--border-soft)]">
                  {t("live.signedInAs", {
                    name:
                      firebaseUser.displayName || firebaseUser.email || "Google",
                  })}
                </span>
                {onSignOutGoogle && (
                  <button
                    type="button"
                    onClick={() => void onSignOutGoogle()}
                    className="inline-flex items-center gap-1 text-[var(--primary)] font-bold hover:underline cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" aria-hidden="true" />
                    <span>{t("live.signOut")}</span>
                  </button>
                )}
              </div>
            ) : (
              onSignInGoogle && (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle()}
                  className="editorial-btn-ghost px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t("live.signInGoogle")}
                </button>
              )
            )}
          </div>

          {pendingShareCode && !firebaseUser && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-xl bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-xs font-semibold text-[var(--status-unclear-text)] flex flex-wrap items-center justify-between gap-2"
            >
              <span>{t("live.signInRequiredCode")}</span>
              {onSignInGoogle && (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle()}
                  className="editorial-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  {t("live.signInGoogle")}
                </button>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!codeInput.trim() || isOpeningCode) return;
              void onOpenBriefByCode(codeInput);
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={t("live.openByCodePlaceholder")}
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)] text-xs sm:text-sm font-mono-tabular text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={isOpeningCode || !codeInput.trim()}
              className="editorial-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isOpeningCode ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isOpeningCode ? t("live.openingBrief") : t("live.openByCodeBtn")}
              </span>
            </button>
          </form>

          {codeLookupError && (
            <p
              role="alert"
              className="text-xs font-semibold text-[var(--status-missing-text)]"
            >
              {codeLookupError}
            </p>
          )}
        </section>
      )}

      {/* Dedicated Section 1: Live Cross-Device Briefs (Real-Time Sync) */}
      {(() => {
        const liveCloudItems = briefs.filter((item) => Boolean(item.cloudBrief));
        const demoItems = briefs.filter((item) => !item.cloudBrief);

        const renderBriefCard = (item: FreelancerSharedBrief) => {
          const metrics = calculateReadiness(item.brief);
          const status =
            item.deliveryStatus ??
            (item.stage === "IN_PROGRESS" ||
            item.stage === "DELIVERED" ||
            item.stage === "PROJECT_CLOSED"
              ? "Accepted"
              : "Sent");

          return (
            <motion.button
              key={item.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.995 }}
              onClick={() => handleOpenBrief(item.id)}
              className="editorial-surface p-5 sm:p-6 text-left flex flex-col gap-4 cursor-pointer hover:border-[var(--primary)] transition-colors"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-[var(--ink)]">
                      {item.title}
                    </h3>
                    {item.shareCode && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] font-mono-tabular text-[10px] font-bold">
                        <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          {t("live.liveSyncBadge")} · {item.shareCode}
                        </span>
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono-tabular text-[10px] font-bold uppercase ${
                        status === "Accepted" || status === "Completed"
                          ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                          : status === "Declined"
                          ? "bg-[var(--status-missing-bg)] text-[var(--status-missing-text)]"
                          : status === "Viewed" || status === "Change Requested"
                          ? "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)]"
                          : "bg-[var(--soft)] text-[var(--ink)]"
                      }`}
                    >
                      {translatePhrase(status)}
                    </span>
                  </div>
                  <span className="text-xs font-mono-tabular text-[var(--ink-secondary)]">
                    {t("fl.sharedBy", {
                      by: item.clientLabel,
                      date: formatSharedDate(item.sharedAt),
                    })}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="font-mono-tabular text-[10px] font-bold text-[var(--ink-secondary)]">
                      {t("fl.readinessCap")}
                    </div>
                    <div className="font-mono-tabular text-xl font-extrabold text-[var(--primary)]">
                      {metrics.percentage}%
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[var(--primary)]" aria-hidden="true" />
                </div>
              </div>

              <p className="text-sm text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                &ldquo;{item.brief.original}&rdquo;
              </p>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
                <span className="px-2.5 py-1 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] font-semibold">
                  {t("fl.confirmedPill", { count: item.brief.confirmed.length })}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] font-semibold">
                  {t("fl.unclearPill", { count: item.brief.unclear.length })}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--status-missing-bg)] text-[var(--status-missing-text)] font-semibold">
                  {t("fl.missingPill", { count: item.brief.missing.length })}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--soft)] text-[var(--ink)] font-semibold">
                  {t("fl.questionsPill", { count: item.brief.questions.length })}
                </span>
              </div>
            </motion.button>
          );
        };

        return (
          <>
            {liveCloudItems.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-mono-tabular text-xs font-bold text-[var(--primary)] uppercase tracking-wide inline-flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t("fl.liveBriefsSectionTitle")}</span>
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      {t("fl.liveBriefsSectionSub")}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4">
                  {liveCloudItems.map(renderBriefCard)}
                </div>
              </div>
            )}

            {/* Section 2: Instant In-Browser Demo Freelancer Inbox */}
            <div className="flex flex-col gap-4">
              {liveCloudItems.length > 0 && (
                <h3 className="font-mono-tabular text-xs font-bold text-[var(--ink-secondary)] uppercase tracking-wide pt-2 border-t border-[var(--border-hairline)]">
                  {t("fl.demoInboxSectionTitle")}
                </h3>
              )}

              {/* Freelancer Account Switcher */}
              {canSwitchDemoFreelancer && onSwitchDemoFreelancer && (
                <div className="editorial-sheet p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono-tabular text-xs font-bold text-[var(--ink-secondary)]">
                    {t("fl.accountSwitcher")}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {DEMO_FREELANCERS.map((fl) => {
                      const isCurrent = fl.id === activeFreelancer.id;
                      const count = briefCountsByFreelancer[fl.id] ?? 0;
                      return (
                        <button
                          key={fl.id}
                          type="button"
                          onClick={() => onSwitchDemoFreelancer(fl.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            isCurrent
                              ? "bg-[var(--primary)] text-[var(--on-primary)]"
                              : "bg-[var(--bg)] text-[var(--ink)] border border-[var(--border-soft)] hover:border-[var(--primary)]"
                          }`}
                        >
                          <span>{fl.name}</span>
                          {count > 0 && (
                            <span
                              className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded-full ${
                                isCurrent
                                  ? "bg-[var(--on-primary)]/20 text-[var(--on-primary)]"
                                  : "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {demoItems.length === 0 ? (
                <div className="editorial-surface p-8 sm:p-10 text-center flex flex-col items-center gap-3">
                  <h3 className="text-base sm:text-lg font-extrabold text-[var(--ink)]">
                    {(totalBriefCount ?? 0) === 0
                      ? t("fl.emptyAll")
                      : t("fl.emptyFor", { name: activeFreelancer.name })}
                  </h3>
                  <p className="text-sm text-[var(--ink-secondary)] max-w-md">
                    {(totalBriefCount ?? 0) === 0
                      ? t("fl.emptyAllSub")
                      : t("fl.emptyForSub", { name: activeFreelancer.name })}
                  </p>
                  {onSwitchToClientView && (
                    <button
                      type="button"
                      onClick={onSwitchToClientView}
                      className="editorial-btn-primary mt-1 px-5 py-2.5 text-xs font-bold cursor-pointer"
                    >
                      {t("fl.openClientView")}
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {demoItems.map(renderBriefCard)}
                </div>
              )}
            </div>
          </>
        );
      })()}
    </section>
  );
}
