import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Globe,
  History,
  Home,
  Plus,
  X,
} from "lucide-react";
import type { ClientRequestHistoryItem } from "../lib/clientHistory";
import { useI18n } from "../lib/i18n";
import { exportBrandedBriefPdf } from "../lib/pdfBriefExport";

function formatHistoryDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function getStatusClasses(status: string): string {
  if (status === "Accepted" || status === "Completed") {
    return "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-[var(--status-confirmed-border)]";
  }
  if (status === "Declined") {
    return "bg-[var(--status-missing-bg)] text-[var(--status-missing-text)] border-[var(--status-missing-border)]";
  }
  return "bg-[var(--soft)]/60 text-[var(--ink)] border-[var(--border-soft)]";
}

interface ClientRequestHistoryPanelProps {
  items: ClientRequestHistoryItem[];
  highlightItemId?: string | null;
  onSelectItem?: (item: ClientRequestHistoryItem) => void;
  compact?: boolean;
}

export function ClientRequestHistoryPanel({
  items,
  highlightItemId = null,
  onSelectItem,
  compact = false,
}: ClientRequestHistoryPanelProps) {
  const { t, translatePhrase } = useI18n();

  if (items.length === 0) return null;

  return (
    <section
      aria-label={t("history.title")}
      className={
        compact
          ? "flex flex-col gap-2.5"
          : "editorial-sheet p-5 flex flex-col gap-3.5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[var(--ink)] inline-flex items-center gap-1.5">
            <History className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            <span>{t("history.title")}</span>
          </h3>
          {!compact && (
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {t("history.subtitle")}
            </p>
          )}
        </div>
        <span className="font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--soft)] text-[var(--ink)]">
          {items.length === 1
            ? t("history.countSingle", { count: items.length })
            : t("history.countPlural", { count: items.length })}
        </span>
      </div>

      <ul
        className={`flex flex-col gap-2 ${
          compact ? "max-h-56 overflow-y-auto pr-1" : ""
        }`}
      >
        {items.map((item) => {
          const isNew = highlightItemId === item.id;
          return (
            <li
              key={item.id}
              className={`rounded-xl border px-3.5 py-3 flex flex-col gap-2 transition-colors ${
                isNew
                  ? "bg-[var(--status-confirmed-bg)]/70 border-[var(--status-confirmed-border)]"
                  : "bg-[var(--bg)]/60 border-[var(--border-soft)]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isNew && (
                      <span className="font-mono-tabular text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--ok)] text-[var(--on-primary)]">
                        {t("history.newBadge")}
                      </span>
                    )}
                    {item.mode === "live" && item.shareCode && (
                      <span className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] inline-flex items-center gap-1">
                        <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                        {item.shareCode}
                      </span>
                    )}
                    <span className="text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1 line-clamp-2">
                    &ldquo;{item.originalRequest}&rdquo;
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink)]">
                    {item.readinessPercent}%
                  </span>
                  <span
                    className={`font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getStatusClasses(
                      item.status
                    )}`}
                  >
                    {translatePhrase(item.status)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-soft)]/60 text-[11px] text-[var(--ink-secondary)]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-semibold text-[var(--ink)]">
                    {t("history.sentTo", { name: item.sentToName })}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                    <Clock className="w-3 h-3 opacity-70" aria-hidden="true" />
                    {formatHistoryDate(item.sentAt)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      exportBrandedBriefPdf({
                        brief: item.brief,
                        projectTitle: item.title,
                        clientName: "Client",
                        freelancerName: item.sentToName,
                        deliveryStatus: item.status,
                        sentAt: item.sentAt,
                      })
                    }
                    className="px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] hover:border-[var(--primary)] text-[11px] font-bold text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>PDF</span>
                  </button>

                  {onSelectItem && !compact && (
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] hover:border-[var(--primary)] text-[11px] font-bold text-[var(--primary)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>{t("history.openBrief")}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface PostSendHistoryModalProps {
  open: boolean;
  latestItem: ClientRequestHistoryItem | null;
  historyItems: ClientRequestHistoryItem[];
  onGoHome: () => void;
  onStay: () => void;
  onStartNewRequest: () => void;
  onOpenFreelancerInbox?: () => void;
}

export function PostSendHistoryModal({
  open,
  latestItem,
  historyItems,
  onGoHome,
  onStay,
  onStartNewRequest,
  onOpenFreelancerInbox,
}: PostSendHistoryModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onStay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onStay]);

  return (
    <AnimatePresence>
      {open && latestItem && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-send-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[var(--ink)]/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onStay}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl editorial-surface p-5 sm:p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[var(--status-confirmed-bg)] border border-[var(--status-confirmed-border)] flex items-center justify-center shrink-0">
                  <CheckCircle2
                    className="w-5 h-5 text-[var(--status-confirmed-text)]"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <p className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--status-confirmed-text)]">
                    {t("history.modalEyebrow")}
                  </p>
                  <h3
                    id="post-send-modal-title"
                    className="text-lg sm:text-xl font-extrabold text-[var(--ink)] leading-snug mt-0.5"
                  >
                    {t("history.modalTitle")}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-0.5">
                    {t("history.modalSub", {
                      name: latestItem.sentToName,
                      pct: latestItem.readinessPercent,
                    })}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label={t("lang.close")}
                onClick={onStay}
                className="p-1.5 rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--soft)]/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Client Request History showing previous requests + newly appended request */}
            <div className="rounded-xl bg-[var(--bg)]/50 border border-[var(--border-soft)] p-3.5">
              <ClientRequestHistoryPanel
                items={historyItems}
                highlightItemId={latestItem.id}
                compact
              />
            </div>

            {/* Ask whether client wants to return to Homepage or stay */}
            <div className="rounded-xl bg-[var(--surface)] border border-[var(--border-soft)] p-4 flex flex-col gap-3">
              <div>
                <p className="text-sm font-extrabold text-[var(--ink)]">
                  {t("history.goHomePrompt")}
                </p>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  {t("history.goHomeSub")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoHome}
                  className="editorial-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Home className="w-4 h-4" aria-hidden="true" />
                  <span>{t("history.goHomeYes")}</span>
                </button>

                <button
                  type="button"
                  onClick={onStay}
                  className="editorial-btn-ghost px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{t("history.goHomeStay")}</span>
                </button>
              </div>
            </div>

            {/* Quick utility actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-soft)]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onStartNewRequest}
                  className="text-xs font-bold text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t("history.startAnother")}</span>
                </button>

                <span className="text-[var(--border-soft)]" aria-hidden="true">
                  ·
                </span>

                <button
                  type="button"
                  onClick={() =>
                    exportBrandedBriefPdf({
                      brief: latestItem.brief,
                      projectTitle: latestItem.title,
                      clientName: "Client",
                      freelancerName: latestItem.sentToName,
                      deliveryStatus: latestItem.status,
                      sentAt: latestItem.sentAt,
                    })
                  }
                  className="text-xs font-bold text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t("pdf.exportBtn")}</span>
                </button>
              </div>

              {latestItem.mode === "demo" && onOpenFreelancerInbox && (
                <button
                  type="button"
                  onClick={onOpenFreelancerInbox}
                  className="text-xs font-bold text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{t("history.previewFreelancer")}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
