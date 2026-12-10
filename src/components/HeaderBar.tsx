import { motion } from "motion/react";
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Check,
  Globe,
  HelpCircle,
  UserCheck,
} from "lucide-react";
import { useI18n } from "../lib/i18n";

export type PipelineStage = 1 | 2 | 3;
export type HeaderViewMode = "landing" | "workspace";
export type ActiveRole = "client" | "freelancer";

interface HeaderBarProps {
  viewMode: HeaderViewMode;
  activeRole: ActiveRole;
  freelancerView?: "inbox" | "dashboard";
  onChangeFreelancerView?: (view: "inbox" | "dashboard") => void;
  currentStage: PipelineStage;
  completedStages: Set<PipelineStage>;
  onGoLanding: () => void;
  onSelectRole: (role: ActiveRole) => void;
  onOpenHelp: () => void;
  onOpenLanguage: () => void;
}

export function HeaderBar({
  viewMode,
  activeRole,
  freelancerView = "inbox",
  onChangeFreelancerView,
  currentStage,
  completedStages,
  onGoLanding,
  onSelectRole,
  onOpenHelp,
  onOpenLanguage,
}: HeaderBarProps) {
  const { currentLanguageOption, t } = useI18n();

  const isLanding = viewMode === "landing";
  const isFreelancerWorkspace = viewMode === "workspace" && activeRole === "freelancer";
  const isClientWorkspace = viewMode === "workspace" && activeRole === "client";

  const currentViewLabel = isLanding
    ? t("nav.overview")
    : isFreelancerWorkspace
    ? t("nav.freelancerView")
    : t("nav.clientView");

  const pipelineSteps: Array<{ num: string; label: string; stage: PipelineStage }> = [
    { num: "01", label: t("nav.step1"), stage: 1 },
    { num: "02", label: t("nav.step2"), stage: 2 },
    { num: "03", label: t("nav.step3"), stage: 3 },
  ];

  return (
    <header
      className={
        isLanding
          ? "bg-transparent border-b border-[var(--border-soft)]"
          : "bg-[var(--bg-card)] border-b border-[var(--border-hairline)]"
      }
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        {/* Left: Brand + Visible Current View Label */}
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onGoLanding}
            className="text-left cursor-pointer group"
          >
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--ink-primary)] font-mono-tabular group-hover:text-[var(--accent-cobalt)] transition-colors">
              BRIEFREADY
            </h1>
          </button>

          <span
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
              isFreelancerWorkspace
                ? "bg-[var(--soft)] text-[var(--primary)] border-[var(--line)]"
                : isClientWorkspace
                ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-[var(--status-confirmed-border)]"
                : "bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border-soft)]"
            }`}
          >
            {isFreelancerWorkspace ? (
              <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : isClientWorkspace ? (
              <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : null}
            <span>{currentViewLabel}</span>
          </span>
        </div>

        {/* Right: Role Switcher + Language Button + Contextual Controls */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          {isLanding && (
            <nav
              aria-label="Landing sections"
              className="hidden md:flex items-center gap-5 text-xs font-semibold text-[var(--ink-secondary)] mr-1"
            >
              <a href="#compare" className="hover:text-[var(--ink-primary)] whitespace-nowrap">
                {t("nav.beforeAfter")}
              </a>
              <a href="#faq" className="hover:text-[var(--ink-primary)] whitespace-nowrap">
                {t("nav.faq")}
              </a>
            </nav>
          )}

          {/* Small Header Toggle: Client | Freelancer */}
          <div
            role="group"
            aria-label="Switch between Client and Freelancer views"
            className="inline-flex items-center p-1 rounded-full bg-[var(--soft)] border border-[var(--line)]"
          >
            <button
              type="button"
              aria-pressed={isClientWorkspace}
              onClick={() => onSelectRole("client")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                isClientWorkspace
                  ? "bg-[var(--primary)] text-[var(--on-primary)]"
                  : "text-[var(--ink)] hover:text-[var(--primary)]"
              }`}
            >
              {t("nav.client")}
            </button>
            <span className="text-[var(--line)] text-xs select-none px-0.5" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              aria-pressed={isFreelancerWorkspace}
              onClick={() => onSelectRole("freelancer")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                isFreelancerWorkspace
                  ? "bg-[var(--primary)] text-[var(--on-primary)]"
                  : "text-[var(--ink)] hover:text-[var(--primary)]"
              }`}
            >
              {t("nav.freelancer")}
            </button>
          </div>

          {/* Multilanguage Selector Button */}
          <button
            type="button"
            onClick={onOpenLanguage}
            aria-label={`${t("lang.button")}: ${currentLanguageOption.nativeName}`}
            className="editorial-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
            <span>{currentLanguageOption.nativeName}</span>
          </button>

          {isFreelancerWorkspace && onChangeFreelancerView && (
            <button
              type="button"
              onClick={() =>
                onChangeFreelancerView(
                  freelancerView === "dashboard" ? "inbox" : "dashboard"
                )
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                freelancerView === "dashboard"
                  ? "editorial-btn-primary"
                  : "editorial-btn-ghost"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {freelancerView === "dashboard"
                  ? t("nav.sharedBriefs")
                  : t("nav.dashboard")}
              </span>
            </button>
          )}

          {!isFreelancerWorkspace && (
            <button
              type="button"
              onClick={onOpenHelp}
              className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={t("nav.guide")}
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("nav.guide")}</span>
            </button>
          )}

          {!isLanding && (
            <button
              type="button"
              onClick={onGoLanding}
              className="editorial-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("nav.overview")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Streamlined Hairline Progress Bar — Guided Client flow */}
      {isClientWorkspace && (
        <div className="border-t border-[var(--border-soft)] bg-[var(--surface)]">
          <nav
            aria-label="Client brief steps"
            className="max-w-[1360px] mx-auto px-4 sm:px-6 py-2"
          >
            <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-mono-tabular">
              {pipelineSteps.map((step, index) => {
                const isCompleted = completedStages.has(step.stage);
                const isCurrent = currentStage === step.stage;

                return (
                  <li key={step.num} className="flex items-center gap-2.5">
                    <span
                      aria-current={isCurrent ? "step" : undefined}
                      className={`relative inline-flex items-center gap-1.5 py-1 whitespace-nowrap transition-colors ${
                        isCurrent
                          ? "text-[var(--accent-cobalt)] font-bold"
                          : isCompleted
                          ? "text-[var(--status-confirmed-text)] font-semibold"
                          : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      {isCompleted && !isCurrent ? (
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <span>{step.num}</span>
                      )}
                      <span>{step.label}</span>
                      {isCurrent && (
                        <motion.span
                          layoutId="pipelineActiveUnderline"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-[var(--accent-cobalt)]"
                        />
                      )}
                    </span>
                    {index < pipelineSteps.length - 1 && (
                      <span className="text-[var(--line)] select-none" aria-hidden="true">
                        →
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      )}
    </header>
  );
}
