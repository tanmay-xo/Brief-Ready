import { useI18n } from "../lib/i18n";

export function FooterReadme() {
  const { t } = useI18n();

  return (
    <footer className="mt-12 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[var(--ink-secondary)] leading-relaxed">
          <div>
            <h3 className="font-mono-tabular font-bold text-[var(--ink-primary)] mb-1">
              {t("footer.howTitle")}
            </h3>
            <p>{t("footer.howBody")}</p>
          </div>
          <div>
            <h3 className="font-mono-tabular font-bold text-[var(--ink-primary)] mb-1">
              {t("footer.privacyTitle")}
            </h3>
            <p>{t("footer.privacyBody")}</p>
          </div>
          <div>
            <h3 className="font-mono-tabular font-bold text-[var(--ink-primary)] mb-1">
              {t("footer.noticeTitle")}
            </h3>
            <p>{t("footer.noticeBody")}</p>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--ink)] font-bold">
          <span>{t("footer.brandLine")}</span>
          <span className="text-[var(--ink-secondary)] font-normal">
            {t("footer.subLine")}
          </span>
        </div>
      </div>
    </footer>
  );
}
