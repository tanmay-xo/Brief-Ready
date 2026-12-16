import { motion } from "motion/react";
import {
  BarChart3,
  Briefcase,
  Check,
  Globe,
  HelpCircle,
  LogOut,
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
  demoUserName?: string | null;
  onSignOutDemo?: () => void;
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
  demoUserName,
  onSignOutDemo,
}: HeaderBarProps) {
  const { currentLanguageOption, t } = useI18n();

  const isLanding = viewMode === "landing";
  const isFreelancerWorkspace = viewMode === "workspace" && activeRole === "freelancer";
  const isClientWorkspace = viewMode === "workspace" && activeRole === "client";

  const currentViewLabel = isFreelancerWorkspace
    ? t("nav.freelancerView")
    : isClientWorkspace
    ? t("nav.clientView")
    : null;

  const pipelineSteps: Array<{ num: string; label: string; stage: PipelineStage }> = [
    { num: "01", label: t("nav.step1"), stage: 1 },
    { num: "02", label: t("nav.step2"), stage: 2 },
    { num: "03", label: t("nav.step3"), stage: 3 },
  ];

  return (
    <header className="navbar-liquid-glass">
      <div className="relative z-10 max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        {/* Left: Brand (redirects to main page) + Workspace Role Indicator */}
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onGoLanding}
            title="BRIEFREADY"
            aria-label="BRIEFREADY"
            className="text-left cursor-pointer group"
          >
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--on-primary)] font-mono-tabular group-hover:opacity-85 transition-opacity whitespace-nowrap shrink-0">
              BRIEFREADY
            </h1>
          </button>

          {currentViewLabel && (
            <span
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${
                isFreelancerWorkspace
                  ? "bg-[color-mix(in_srgb,var(--soft)_20%,transparent)] text-[var(--on-primary)] border-[color-mix(in_srgb,var(--soft)_38%,transparent)]"
                  : "bg-[color-mix(in_srgb,var(--ok)_32%,transparent)] text-[var(--on-primary)] border-[color-mix(in_srgb,var(--bg)_28%,transparent)]"
              }`}
            >
              {isFreelancerWorkspace ? (
                <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{currentViewLabel}</span>
            </span>
          )}
        </div>

        {/* Right: Role Switcher + Language Button + Contextual Controls */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          {isLanding && (
            <nav
              aria-label="Landing sections"
              className="hidden md:flex items-center gap-5 text-xs font-semibold text-[color-mix(in_srgb,var(--bg)_82%,transparent)] mr-1"
            >
              <a
                href="#compare"
                className="hover:text-[var(--on-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {t("nav.beforeAfter")}
              </a>
              <a
                href="#faq"
                className="hover:text-[var(--on-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {t("nav.faq")}
              </a>
            </nav>
          )}

          {/* Small Header Toggle: Client | Freelancer */}
          <div
            role="group"
            aria-label="Switch between Client and Freelancer views"
            className="navbar-glass-segment inline-flex items-center p-1 rounded-full"
          >
            <button
              type="button"
              aria-pressed={isClientWorkspace}
              onClick={() => onSelectRole("client")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                isClientWorkspace
                  ? "bg-[var(--on-primary)] text-[var(--ink)] shadow-sm"
                  : "text-[color-mix(in_srgb,var(--bg)_88%,transparent)] hover:text-[var(--on-primary)]"
              }`}
            >
              {t("nav.client")}
            </button>
            <span
              className="text-[color-mix(in_srgb,var(--bg)_30%,transparent)] text-xs select-none px-0.5"
              aria-hidden="true"
            >
              |
            </span>
            <button
              type="button"
              aria-pressed={isFreelancerWorkspace}
              onClick={() => onSelectRole("freelancer")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                isFreelancerWorkspace
                  ? "bg-[var(--on-primary)] text-[var(--ink)] shadow-sm"
                  : "text-[color-mix(in_srgb,var(--bg)_88%,transparent)] hover:text-[var(--on-primary)]"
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
            className="navbar-glass-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe
              className="w-3.5 h-3.5 text-[color-mix(in_srgb,var(--ok)_42%,var(--bg))] shrink-0"
              aria-hidden="true"
            />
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
                  ? "navbar-glass-btn-active"
                  : "navbar-glass-btn"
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
              className="text-xs font-semibold text-[color-mix(in_srgb,var(--bg)_84%,transparent)] hover:text-[var(--on-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              aria-label={t("nav.guide")}
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("nav.guide")}</span>
            </button>
          )}

          {demoUserName && onSignOutDemo && (
            <button
              type="button"
              onClick={onSignOutDemo}
              title={`${demoUserName} — ${t("login.signOut")}`}
              aria-label={t("login.signOut")}
              className="navbar-glass-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("login.signOut")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Streamlined Hairline Progress Bar — Guided Client flow */}
      {isClientWorkspace && (
        <div className="relative z-10 navbar-liquid-subbar">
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
                          ? "text-[var(--on-primary)] font-bold"
                          : isCompleted
                          ? "text-[var(--status-confirmed-on-dark)] font-semibold"
                          : "text-[color-mix(in_srgb,var(--bg)_66%,transparent)]"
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
                          className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-[var(--on-primary)] rounded-full"
                        />
                      )}
                    </span>
                    {index < pipelineSteps.length - 1 && (
                      <span
                        className="text-[color-mix(in_srgb,var(--bg)_36%,transparent)] select-none"
                        aria-hidden="true"
                      >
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
