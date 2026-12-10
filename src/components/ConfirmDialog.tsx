import { useI18n } from "../lib/i18n";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_45%,transparent)] p-4"
    >
      <div className="editorial-surface max-w-md w-full p-5 sm:p-6 flex flex-col gap-4">
        <div>
          <h2 id="confirm-dialog-title" className="text-lg font-bold text-[var(--ink-primary)]">
            {title}
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] mt-1.5">{description}</p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="editorial-btn-ghost px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {t("confirm.cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 text-xs font-bold bg-[var(--status-missing-text)] text-[var(--on-primary)] rounded-full hover:bg-[var(--ink)] transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
