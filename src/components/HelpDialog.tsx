import { X } from "lucide-react";
import { useI18n } from "../lib/i18n";

interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

export function HelpDialog({ open, onClose }: HelpDialogProps) {
  const { t } = useI18n();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_45%,transparent)] p-4"
    >
      <div className="editorial-surface max-w-lg w-full p-5 sm:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-soft)]">
          <div>
            <span className="font-mono-tabular text-xs font-bold text-[var(--primary)]">
              {t("help.eyebrow")}
            </span>
            <h2 id="help-dialog-title" className="text-lg font-extrabold text-[var(--ink-primary)]">
              {t("help.title")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("lang.close")}
            className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-3 text-sm text-[var(--ink-primary)] leading-relaxed">
          <div>
            <h3 className="font-bold">{t("help.howTitle")}</h3>
            <p className="text-[var(--ink-secondary)] mt-0.5">{t("help.howBody")}</p>
          </div>

          <div>
            <h3 className="font-bold">{t("help.privacyTitle")}</h3>
            <p className="text-[var(--ink-secondary)] mt-0.5">{t("help.privacyBody")}</p>
          </div>

          <div className="p-3 bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-[var(--status-unclear-text)] text-xs sm:text-sm font-medium">
            {t("help.reminder")}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="editorial-btn-primary px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {t("help.gotIt")}
          </button>
        </div>
      </div>
    </div>
  );
}
