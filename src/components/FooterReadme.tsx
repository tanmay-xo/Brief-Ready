import { useI18n } from "../lib/i18n";

export function FooterReadme() {
  const { t } = useI18n();

  return (
    <footer className="mt-12 footer-liquid-glass">
      <div className="relative z-10 max-w-[1360px] mx-auto px-4 sm:px-6 py-7 flex flex-col gap-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[color-mix(in_srgb,var(--bg)_82%,transparent)] leading-relaxed">
          <div className="footer-glass-card p-4">
            <h3 className="font-mono-tabular font-bold tracking-wide text-[var(--on-primary)] mb-1.5">
              {t("footer.howTitle")}
            </h3>
            <p>{t("footer.howBody")}</p>
          </div>
          <div className="footer-glass-card p-4">
            <h3 className="font-mono-tabular font-bold tracking-wide text-[var(--on-primary)] mb-1.5">
              {t("footer.privacyTitle")}
            </h3>
            <p>{t("footer.privacyBody")}</p>
          </div>
          <div className="footer-glass-card p-4">
            <h3 className="font-mono-tabular font-bold tracking-wide text-[var(--on-primary)] mb-1.5">
              {t("footer.noticeTitle")}
            </h3>
            <p>{t("footer.noticeBody")}</p>
          </div>
        </div>

        <div className="pt-3.5 border-t border-[color-mix(in_srgb,var(--bg)_18%,transparent)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--on-primary)] font-bold">
          <span>{t("footer.brandLine")}</span>
          <span className="text-[color-mix(in_srgb,var(--bg)_74%,transparent)] font-normal">
            {t("footer.subLine")}
          </span>
        </div>
      </div>
    </footer>
  );
}
