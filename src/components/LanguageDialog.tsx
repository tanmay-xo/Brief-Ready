import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Globe, X } from "lucide-react";
import {
  SUPPORTED_LANGUAGES,
  useI18n,
  type LanguageCode,
  type LanguageOption,
} from "../lib/i18n";

interface LanguageDialogProps {
  open: boolean;
  onClose: () => void;
  onSelectLanguage: (option: LanguageOption) => void;
}

export function LanguageDialog({
  open,
  onClose,
  onSelectLanguage,
}: LanguageDialogProps) {
  const { language, t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handlePick = (opt: LanguageOption) => {
    onSelectLanguage(opt);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="language-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="language-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_48%,transparent)] backdrop-blur-[2px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="editorial-surface max-w-md w-full p-5 sm:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-soft)]">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--soft)] border border-[var(--line)]/60 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Globe className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] block">
                    {t("lang.modalEyebrow")}
                  </span>
                  <h2
                    id="language-dialog-title"
                    className="text-base sm:text-lg font-extrabold text-[var(--ink-primary)] leading-snug mt-0.5"
                  >
                    {t("lang.modalTitle")}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={t("lang.close")}
                className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[var(--ink-secondary)] -mt-1 leading-relaxed">
              {t("lang.modalSubtitle")}
            </p>

            <div
              role="radiogroup"
              aria-label={t("lang.modalTitle")}
              className="flex flex-col gap-2"
            >
              {SUPPORTED_LANGUAGES.map((opt) => {
                const isSelected = (language as LanguageCode) === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handlePick(opt)}
                    className={`w-full px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? "bg-[var(--status-confirmed-bg)] border-[var(--primary)] ring-1 ring-[var(--primary)]/25"
                        : "bg-[var(--bg)] border-[var(--border-soft)] hover:border-[var(--primary)] hover:bg-[var(--surface)]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono-tabular text-[11px] font-extrabold px-2.5 py-1 rounded-lg shrink-0 ${
                          isSelected
                            ? "bg-[var(--primary)] text-[var(--on-primary)]"
                            : "bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink)]"
                        }`}
                      >
                        {opt.shortCode}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-sm font-extrabold text-[var(--ink)]">
                            {opt.nativeName}
                          </span>
                          {opt.englishName !== opt.nativeName && (
                            <span className="text-xs font-medium text-[var(--ink-secondary)]">
                              ({opt.englishName})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--ink-secondary)] block truncate">
                          {opt.tagline}
                        </span>
                      </div>
                    </div>

                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--status-confirmed-text)] shrink-0">
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t("lang.current")}</span>
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-4 h-4 rounded-full border border-[var(--line)] bg-[var(--surface)] shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
