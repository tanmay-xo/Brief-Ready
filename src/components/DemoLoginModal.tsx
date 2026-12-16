import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  UserCheck,
  X,
} from "lucide-react";
import type { ActiveRole } from "./HeaderBar";
import { useI18n } from "../lib/i18n";

export interface DemoAccountInfo {
  role: ActiveRole;
  name: string;
  email: string;
  password: string;
}

export const DEMO_ACCOUNTS: Record<ActiveRole, DemoAccountInfo> = {
  client: {
    role: "client",
    name: "Demo Client",
    email: "demo.client@briefready.app",
    password: "BriefReady2026",
  },
  freelancer: {
    role: "freelancer",
    name: "Demo Freelancer",
    email: "demo.freelancer@briefready.app",
    password: "BriefReady2026",
  },
};

interface DemoLoginModalProps {
  open: boolean;
  initialRole: ActiveRole;
  onClose: () => void;
  onSuccess: (account: DemoAccountInfo) => void;
}

export function DemoLoginModal({
  open,
  initialRole,
  onClose,
  onSuccess,
}: DemoLoginModalProps) {
  const { t } = useI18n();
  const [role, setRole] = useState<ActiveRole>(initialRole);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justFilled, setJustFilled] = useState(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setRole(initialRole);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setError(null);
    setJustFilled(false);

    const timer = window.setTimeout(() => {
      emailInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, initialRole]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const activeDemo = DEMO_ACCOUNTS[role];

  const handleSwitchRole = (nextRole: ActiveRole) => {
    setRole(nextRole);
    setError(null);
    setJustFilled(false);
    if (
      email.trim().toLowerCase() === DEMO_ACCOUNTS.client.email ||
      email.trim().toLowerCase() === DEMO_ACCOUNTS.freelancer.email
    ) {
      setEmail(DEMO_ACCOUNTS[nextRole].email);
      setPassword(DEMO_ACCOUNTS[nextRole].password);
    }
  };

  const handleAutoFill = () => {
    setEmail(activeDemo.email);
    setPassword(activeDemo.password);
    setError(null);
    setJustFilled(true);
    window.setTimeout(() => setJustFilled(false), 1800);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();

    if (!normalizedEmail || !trimmedPassword) {
      setError(t("login.errEmpty"));
      return;
    }

    const matchedAccount = (Object.values(DEMO_ACCOUNTS) as DemoAccountInfo[]).find(
      (acc) =>
        acc.email.toLowerCase() === normalizedEmail &&
        acc.password === trimmedPassword
    );

    if (!matchedAccount) {
      setError(t("login.errInvalid"));
      return;
    }

    setError(null);
    onSuccess(matchedAccount);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="demo-login-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-login-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_52%,transparent)] backdrop-blur-[3px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="editorial-surface max-w-md w-full overflow-hidden max-h-[92vh] overflow-y-auto"
          >
            {/* Dark green-teal liquid glass header matching navbar & footer */}
            <div className="footer-liquid-glass border-t-0 border-b border-[color-mix(in_srgb,var(--bg)_18%,transparent)] px-6 pt-5 pb-5">
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[color-mix(in_srgb,var(--bg)_78%,transparent)]">
                    <span className="font-mono-tabular font-extrabold tracking-tight text-[var(--on-primary)]">
                      BRIEFREADY
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium">{t("login.eyebrow")}</span>
                  </div>
                  <h2
                    id="demo-login-title"
                    className="font-editorial-serif text-2xl sm:text-[26px] font-semibold text-[var(--on-primary)] leading-tight mt-2 [text-wrap:balance]"
                  >
                    {role === "freelancer"
                      ? t("login.titleFreelancer")
                      : t("login.titleClient")}
                  </h2>
                  <p className="text-xs sm:text-sm text-[color-mix(in_srgb,var(--bg)_82%,transparent)] mt-1.5 leading-relaxed">
                    {t("login.subtitle")}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t("login.close")}
                  className="p-2 rounded-full text-[color-mix(in_srgb,var(--bg)_84%,transparent)] hover:text-[var(--on-primary)] hover:bg-[color-mix(in_srgb,var(--bg)_14%,transparent)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 flex flex-col gap-5 bg-[var(--surface)]">
              {/* Role Segmented Control */}
              <div
                role="tablist"
                aria-label="Account type"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === "client"}
                  onClick={() => handleSwitchRole("client")}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                    role === "client"
                      ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-sm"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("login.roleClient")}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === "freelancer"}
                  onClick={() => handleSwitchRole("freelancer")}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                    role === "freelancer"
                      ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-sm"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t("login.roleFreelancer")}</span>
                </button>
              </div>

              {/* Login Form */}
              <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="demo-login-email"
                    className="text-xs font-bold text-[var(--ink)]"
                  >
                    {t("login.emailLabel")}
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      ref={emailInputRef}
                      id="demo-login-email"
                      type="email"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={activeDemo.email}
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)]/65 focus:border-[var(--primary)] focus:bg-[var(--surface)] transition-colors"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="demo-login-password"
                    className="text-xs font-bold text-[var(--ink)]"
                  >
                    {t("login.passwordLabel")}
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="demo-login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={t("login.passwordPlaceholder")}
                      className="w-full h-11 pl-10 pr-11 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)]/65 focus:border-[var(--primary)] focus:bg-[var(--surface)] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? t("login.hidePassword")
                          : t("login.showPassword")
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--status-missing-bg)] border border-[var(--status-missing-border)]/50 text-xs font-semibold text-[var(--status-missing-text)] leading-relaxed"
                  >
                    <AlertCircle
                      className="w-4 h-4 shrink-0 mt-0.5 text-[var(--bad)]"
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="editorial-btn-primary w-full h-11 px-5 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer mt-1"
                >
                  <span>
                    {role === "freelancer"
                      ? t("login.submitFreelancer")
                      : t("login.submitClient")}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </form>

              {/* Subtle divider + Judge Demo Account Helper */}
              <div className="pt-4 border-t border-[var(--border-soft)] flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                    <KeyRound
                      className="w-3.5 h-3.5 text-[var(--primary)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{t("login.demoBoxTitle")}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleAutoFill}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {justFilled ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{t("login.filledToast")}</span>
                      </>
                    ) : (
                      <span>{t("login.fillDemo")}</span>
                    )}
                  </button>
                </div>

                <div className="rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] px-3.5 py-2.5 flex flex-col gap-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ink-secondary)] font-medium">
                      {t("login.emailLabel")}
                    </span>
                    <span className="font-mono-tabular font-semibold text-[var(--ink)] select-all truncate">
                      {activeDemo.email}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ink-secondary)] font-medium">
                      {t("login.passwordLabel")}
                    </span>
                    <span className="font-mono-tabular font-semibold text-[var(--ink)] select-all">
                      {activeDemo.password}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSuccess(activeDemo)}
                  className="editorial-btn-ghost w-full h-10 px-4 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{t("login.instantDemo")}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
