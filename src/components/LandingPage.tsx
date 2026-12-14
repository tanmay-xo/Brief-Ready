import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import {
  ArrowRight,
  ChevronDown,
  MoveHorizontal,
} from "lucide-react";
import { BASELINE_TBC_CATEGORIES, DEMO_PRESETS, type DemoPreset } from "../lib/presets";
import { useI18n, type TranslationKey } from "../lib/i18n";
import { BlueprintCanvas } from "./BlueprintCanvas";

interface LandingPageProps {
  onGetStarted: () => void;
  onOpenFreelancerDemo?: () => void;
  onSelectPresetAndGo: (preset: DemoPreset) => void;
}

interface SimSample {
  id: string;
  tabLabel: string;
  presetIndex: number;
  segments: Array<{ text: string; tone?: "confirmed" | "unclear" }>;
  confirmedLabel: string;
  unclearLabel: string;
  missingLabel: string;
  topQuestion: string;
  readiness: number;
  tbcCount: number;
}

const SIM_SAMPLES: SimSample[] = [
  {
    id: "web",
    tabLabel: "Sample Brief",
    presetIndex: 0,
    segments: [
      { text: "Build a " },
      { text: "modern", tone: "unclear" },
      { text: " " },
      { text: "website", tone: "confirmed" },
      { text: " " },
      { text: "quickly", tone: "unclear" },
      { text: ". Make it look " },
      { text: "premium", tone: "unclear" },
      { text: " and add some " },
      { text: "AI features", tone: "unclear" },
      { text: "." },
    ],
    confirmedLabel: "Website (web platform)",
    unclearLabel: "\"modern\" · \"quickly\" · \"premium\" · \"AI features\"",
    missingLabel: "Page Count · Assets · Budget · Acceptance",
    topQuestion: "What is your exact launch deadline and allocated budget range?",
    readiness: 11,
    tbcCount: 4,
  },
];

const BASELINE_DETAILS: Array<{ risk: string; question: string }> = [
  {
    risk: "Building native mobile when the client only budgeted for responsive web.",
    question: "Which exact platforms must be supported at launch (web, iOS, Android)?",
  },
  {
    risk: "A 'simple site' turns into 18 unquoted screens mid-sprint.",
    question: "How many distinct pages or screens are included in version 1?",
  },
  {
    risk: "Hidden admin dashboards, auth roles, or live tracking blow up estimates.",
    question: "What are the must-have workflows and user roles for launch?",
  },
  {
    risk: "Launch stalls for weeks waiting on copy, logos, and product photos.",
    question: "Who is responsible for delivering final text, images, and brand assets?",
  },
  {
    risk: "'Quickly' or 'ASAP' creates conflict over test vs. production dates.",
    question: "What is the exact target launch date and interim review milestone?",
  },
  {
    risk: "Open-ended pricing or post-event payment creates severe cashflow risk.",
    question: "What is your approved budget range and milestone deposit schedule?",
  },
  {
    risk: "Subjective 'looks premium' rejections trigger endless unpaid revisions.",
    question: "What measurable criteria and sign-off process define a completed build?",
  },
];

const LANDING_FAQS: Array<{
  id: string;
  question: string;
  answer: string;
  includesSevenChecks?: boolean;
}> = [
  {
    id: "how-it-works",
    question: "How does BriefReady work?",
    answer:
      "Write or paste your project idea in plain words—live suggestions help define your statement as you type. BriefReady highlights confirmed details in green and vague phrases in amber, walks you through up to 7 quick questions in your own words, and lets you pick a freelancer and send the final brief.",
  },
  {
    id: "seven-checks",
    question: "What are the 7 categories BriefReady checks in every project brief?",
    answer:
      "Every client request is checked against 7 core areas that prevent scope creep and surprise costs. Click any category below to see the risk and the question BriefReady asks:",
    includesSevenChecks: true,
  },
  {
    id: "no-account",
    question: "Do I need an account or password to use it?",
    answer:
      "No sign-up is needed. Click Get started to create and send a brief right away, and use the Client | Freelancer switch in the header to view incoming briefs from the freelancer side in the same browser.",
  },
  {
    id: "hinglish-support",
    question: "Does it understand casual WhatsApp messages and Hinglish?",
    answer:
      "Yes. BriefReady runs directly in your browser and detects both English and everyday Hinglish phrases (such as jaldi, sasta, simple sa, or baad mein dekhenge) so nothing vague slips through.",
  },
  {
    id: "view-sent-brief",
    question: "Can I view the exact brief sent to my freelancer?",
    answer:
      "Yes. Right after sending, you see live delivery status (Sent → Viewed → Accepted or Declined) along with View sent brief and Copy sent brief options to inspect the exact copy shared with your freelancer.",
  },
];

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value]);

  return <span>{display}</span>;
}

function CircularReadinessGauge({ percentage, tbcCount }: { percentage: number; tbcCount: number }) {
  const { t } = useI18n();
  const size = 184;
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      {/* Subtle pulsing aura behind gauge */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.08, 1], opacity: [0.22, 0.4, 0.22] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        className="absolute w-32 h-32 rounded-full bg-[var(--primary)]/35 blur-xl pointer-events-none"
      />

      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 relative z-10">
        {/* Continuously rotating outer precision dial ring */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius + 8}
          fill="none"
          stroke="var(--line)"
          strokeOpacity="0.4"
          strokeWidth="1.2"
          strokeDasharray="2 7"
          animate={{ rotate: 360 }}
          transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "50% 50%" }}
        />
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg)"
          strokeOpacity="0.16"
          strokeWidth={strokeWidth}
        />
        {/* Animated Arc */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={percentage >= 20 ? "var(--status-confirmed-on-dark)" : "var(--warn)"}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>

      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center">
        <span className="font-mono-tabular text-[10px] tracking-widest text-[var(--ink-muted-dark)] uppercase">
          {t("landing.readiness")}
        </span>
        <span className="font-mono-tabular text-4xl font-extrabold text-[var(--bg)] leading-none mt-1">
          <AnimatedNumber value={percentage} />%
        </span>
        <span className="font-mono-tabular text-[11px] text-[var(--status-missing-on-dark)] mt-1.5">
          {t("landing.tbcOpen", { count: tbcCount })}
        </span>
      </div>
    </div>
  );
}

export function LandingPage({
  onGetStarted,
  onOpenFreelancerDemo,
  onSelectPresetAndGo,
}: LandingPageProps) {
  const { t, translatePhrase } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const [simIndex, setSimIndex] = useState(0);
  const [stageHovered, setStageHovered] = useState(false);
  const [heroHeadlineMode, setHeroHeadlineMode] = useState<"quote" | "brand">("quote");
  const [heroTitleHovered, setHeroTitleHovered] = useState(false);
  const [activeFaqId, setActiveFaqId] = useState<string | null>("how-it-works");
  const [activeBaselineIdx, setActiveBaselineIdx] = useState<number>(0);

  const [wipePercent, setWipePercent] = useState(52);
  const [isDraggingWipe, setIsDraggingWipe] = useState(false);
  const wipeContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingWipeRef = useRef(false);

  const heroWords: Array<{ text: string; serif: boolean }> = [
    ...t("landing.heroPre")
      .split(/\s+/)
      .filter(Boolean)
      .map((text) => ({ text, serif: false })),
    { text: t("landing.heroSerif1"), serif: true },
    { text: t("landing.heroSerif2"), serif: true },
    ...t("landing.heroPost")
      .split(/\s+/)
      .filter(Boolean)
      .map((text) => ({ text, serif: false })),
  ];

  const simSamples: SimSample[] = [
    {
      id: "web",
      tabLabel: t("landing.tabWebsite"),
      presetIndex: 0,
      segments: [
        { text: t("landing.simPrefix1") },
        { text: t("landing.simModern"), tone: "unclear" },
        { text: " " },
        { text: t("landing.simWebsite"), tone: "confirmed" },
        { text: " " },
        { text: t("landing.simQuickly"), tone: "unclear" },
        { text: t("landing.simMid") },
        { text: t("landing.simPremium"), tone: "unclear" },
        { text: t("landing.simAndAdd") },
        { text: t("landing.simAi"), tone: "unclear" },
        { text: "." },
      ],
      confirmedLabel: t("landing.simConfirmed"),
      unclearLabel: `"${t("landing.simModern")}" · "${t("landing.simQuickly")}" · "${t("landing.simPremium")}" · "${t("landing.simAi")}"`,
      missingLabel: t("landing.simMissing"),
      topQuestion: t("landing.simTopQ"),
      readiness: 11,
      tbcCount: 4,
    },
    {
      id: "mobile",
      tabLabel: t("landing.tabMobileApp"),
      presetIndex: 1,
      segments: [
        { text: t("landing.simAppPrefix1") },
        { text: t("landing.simAppSimple"), tone: "unclear" },
        { text: " " },
        { text: t("landing.simAppDelivery"), tone: "confirmed" },
        { text: " " },
        { text: t("landing.simAppAsap"), tone: "unclear" },
        { text: t("landing.simAppMid") },
        { text: t("landing.simAppFlex"), tone: "unclear" },
        { text: " — " },
        { text: t("landing.simAppLater"), tone: "unclear" },
        { text: "." },
      ],
      confirmedLabel: t("landing.simAppConfirmed"),
      unclearLabel: `"${t("landing.simAppSimple")}" · "${t("landing.simAppAsap")}" · "${t("landing.simAppFlex")}" · "${t("landing.simAppLater")}"`,
      missingLabel: t("landing.simAppMissing"),
      topQuestion: t("landing.simAppTopQ"),
      readiness: 14,
      tbcCount: 5,
    },
    {
      id: "hinglish",
      tabLabel: t("landing.tabHinglish"),
      presetIndex: 2,
      segments: [
        { text: t("landing.simHglPrefix1") },
        { text: t("landing.simHglCheap"), tone: "unclear" },
        { text: " & " },
        { text: t("landing.simHglModern"), tone: "unclear" },
        { text: " " },
        { text: t("landing.simHglShop"), tone: "confirmed" },
        { text: " " },
        { text: t("landing.simHglJaldi"), tone: "unclear" },
        { text: t("landing.simHglMid") },
        { text: t("landing.simHglLater"), tone: "unclear" },
        { text: "." },
      ],
      confirmedLabel: t("landing.simHglConfirmed"),
      unclearLabel: `"${t("landing.simHglCheap")}" · "${t("landing.simHglModern")}" · "${t("landing.simHglJaldi")}" · "${t("landing.simHglLater")}"`,
      missingLabel: t("landing.simHglMissing"),
      topQuestion: t("landing.simHglTopQ"),
      readiness: 12,
      tbcCount: 5,
    },
  ];

  const landingFaqs: Array<{
    id: string;
    question: string;
    answer: string;
    includesSevenChecks?: boolean;
  }> = [
    { id: "how-it-works", question: t("faq.q1"), answer: t("faq.a1") },
    { id: "seven-checks", question: t("faq.q2"), answer: t("faq.a2"), includesSevenChecks: true },
    { id: "no-account", question: t("faq.q3"), answer: t("faq.a3") },
    { id: "hinglish-support", question: t("faq.q4"), answer: t("faq.a4") },
    { id: "view-sent-brief", question: t("faq.q5"), answer: t("faq.a5") },
    { id: "pdf-and-sync", question: t("faq.q6"), answer: t("faq.a6") },
  ];

  const activeSim = simSamples[simIndex] ?? simSamples[0];

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 30,
    restDelta: 0.001,
  });

  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(35);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 28 });
  const spotlightBg = useMotionTemplate`radial-gradient(520px circle at ${smoothX}% ${smoothY}%, color-mix(in srgb, var(--primary) 30%, transparent), transparent 65%)`;

  useEffect(() => {
    if (stageHovered || simSamples.length <= 1) return;
    const timer = window.setInterval(() => {
      setSimIndex((prev) => (prev + 1) % simSamples.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [stageHovered, simSamples.length]);

  useEffect(() => {
    if (prefersReducedMotion || heroTitleHovered) return;
    const delayMs = heroHeadlineMode === "quote" ? 3600 : 2700;
    const timer = window.setTimeout(() => {
      setHeroHeadlineMode((prev) => (prev === "quote" ? "brand" : "quote"));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [heroHeadlineMode, heroTitleHovered, prefersReducedMotion]);

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set(((e.clientX - rect.left) / rect.width) * 100);
    mouseY.set(((e.clientY - rect.top) / rect.height) * 100);
  };

  const updateWipeFromClientX = (clientX: number) => {
    const el = wipeContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setWipePercent(Math.max(0, Math.min(100, Math.round(pct * 10) / 10)));
  };

  const stopWipeDrag = () => {
    isDraggingWipeRef.current = false;
    setIsDraggingWipe(false);
  };

  return (
    <div className="flex flex-col gap-20 sm:gap-28 pb-10">
      {/* Scroll Progress Hairline */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: "left" }}
        className="fixed top-0 left-0 right-0 h-[2px] bg-[color-mix(in_srgb,var(--ok)_45%,var(--bg))] z-50 pointer-events-none"
      />

      {/* 1. HERO MASTHEAD OVER INTERACTIVE BLUEPRINT CANVAS */}
      <section aria-labelledby="landing-hero-title" className="relative pt-0">
        <div className="relative overflow-hidden pt-5 pb-7 sm:pt-7 sm:pb-10 px-2">
          <BlueprintCanvas className="pointer-events-none absolute inset-0 w-full h-full opacity-80" />

          {/* Subtle floating ambient glow orbs */}
          <motion.div
            aria-hidden="true"
            animate={{ y: [0, -14, 0], x: [0, 10, 0], scale: [1, 1.06, 1] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -top-10 left-1/4 w-72 h-72 rounded-full bg-[var(--primary)]/12 blur-3xl"
          />
          <motion.div
            aria-hidden="true"
            animate={{ y: [0, 12, 0], x: [0, -12, 0], scale: [1, 1.05, 1] }}
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute bottom-0 right-1/4 w-64 h-64 rounded-full bg-[var(--ok)]/12 blur-3xl"
          />

          <div className="relative z-10 max-w-4xl mx-auto text-center flex flex-col items-center gap-6">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-mono-tabular text-[var(--ink-secondary)]"
            >
              <span className="text-[var(--accent-cobalt)] font-bold">{t("landing.kicker1")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("landing.kicker2")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("landing.kicker3")}</span>
            </motion.div>

            {/* Kinetic Display Headline: quote slides left and BriefReady pops up in the exact same position & size */}
            <h2
              id="landing-hero-title"
              onMouseEnter={() => setHeroTitleHovered(true)}
              onMouseLeave={() => setHeroTitleHovered(false)}
              className="relative grid place-items-center w-full text-[clamp(2.5rem,6.4vw,5.4rem)] font-extrabold tracking-[-0.03em] leading-[1.14] text-[var(--ink-primary)] overflow-hidden py-2"
            >
              {/* Invisible sizer locks height & center point so switching causes zero layout shift */}
              <span
                aria-hidden="true"
                className="col-start-1 row-start-1 invisible pointer-events-none select-none flex flex-wrap justify-center gap-x-[0.26em] gap-y-1 [text-wrap:balance]"
              >
                {heroWords.map((word, idx) => (
                  <span
                    key={`sizer-${word.text}-${idx}`}
                    className={`inline-block ${
                      word.serif ? "font-editorial-serif font-semibold tracking-[-0.01em] px-[0.06em]" : ""
                    }`}
                  >
                    {word.text}
                  </span>
                ))}
              </span>

              <AnimatePresence initial={false}>
                {heroHeadlineMode === "quote" ? (
                  <motion.span
                    key="hero-quote"
                    initial={{ x: 72, opacity: 0, filter: "blur(4px)" }}
                    animate={{ x: 0, opacity: 1, filter: "blur(0px)" }}
                    exit={{ x: -110, opacity: 0, filter: "blur(6px)" }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="col-start-1 row-start-1 flex flex-wrap justify-center gap-x-[0.26em] gap-y-1 [text-wrap:balance]"
                  >
                    {heroWords.map((word, idx) => (
                      <motion.span
                        key={`${word.text}-${idx}`}
                        initial={{ y: 14, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{
                          duration: 0.42,
                          delay: 0.03 + idx * 0.04,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`inline-block ${
                          word.serif
                            ? "font-editorial-serif font-semibold tracking-[-0.01em] px-[0.06em] text-[var(--accent-cobalt)]"
                            : ""
                        }`}
                      >
                        {word.text}
                      </motion.span>
                    ))}
                  </motion.span>
                ) : (
                  <motion.span
                    key="hero-brand"
                    initial={{ scale: 0.72, y: 16, opacity: 0, filter: "blur(4px)" }}
                    animate={{
                      scale: 1,
                      y: 0,
                      opacity: 1,
                      filter: "blur(0px)",
                      transition: {
                        scale: { type: "spring", stiffness: 360, damping: 24, delay: 0.14 },
                        y: { type: "spring", stiffness: 360, damping: 24, delay: 0.14 },
                        opacity: { duration: 0.3, delay: 0.14 },
                        filter: { duration: 0.3, delay: 0.14 },
                      },
                    }}
                    exit={{
                      scale: 0.9,
                      x: -72,
                      opacity: 0,
                      filter: "blur(4px)",
                      transition: { duration: 0.34, ease: [0.4, 0, 0.2, 1] },
                    }}
                    className="col-start-1 row-start-1 inline-flex items-baseline justify-center whitespace-nowrap text-[clamp(3.2rem,8.6vw,7.2rem)] font-black tracking-[-0.04em] leading-none"
                  >
                    <span className="[-webkit-text-stroke:0.022em_currentColor]">Brief</span>
                    <span className="font-editorial-serif font-black tracking-[-0.02em] text-[var(--accent-cobalt)] [-webkit-text-stroke:0.016em_currentColor]">
                      Ready
                    </span>
                  </motion.span>
                )}
              </AnimatePresence>
            </h2>

            {/* Clear 1-sentence value prop for first-time visitors */}
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.24 }}
              className="max-w-2xl text-sm sm:text-base text-[var(--ink-secondary)] leading-relaxed text-balance"
            >
              {t("landing.heroSubtitle")}
            </motion.p>

            {/* Floating Kinetic Telemetry Badges */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.34 }}
              className="flex flex-wrap items-center justify-center gap-2.5 pt-1"
            >
              {[
                { label: t("landing.badge1"), delay: 0 },
                { label: t("landing.badge2"), delay: 0.8 },
                { label: t("landing.badge3"), delay: 1.6 },
              ].map((chip) => (
                <motion.span
                  key={chip.label}
                  animate={{ y: [0, -4, 0] }}
                  transition={{
                    duration: 3.4,
                    delay: chip.delay,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] backdrop-blur-sm border border-[var(--border-soft)] shadow-sm font-mono-tabular text-[11px] font-semibold text-[var(--ink-secondary)]"
                >
                  {chip.label}
                </motion.span>
              ))}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.44 }}
              className="flex flex-wrap items-center justify-center gap-3 pt-1"
            >
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={onGetStarted}
                className="group editorial-btn-primary px-8 py-4 text-sm sm:text-base font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>{t("landing.getStarted")}</span>
                <ArrowRight
                  className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </motion.button>

              {onOpenFreelancerDemo && (
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onOpenFreelancerDemo}
                  className="editorial-btn-ghost bg-[var(--surface)] px-6 py-4 text-sm sm:text-base font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>{t("landing.exploreFreelancer")}</span>
                </motion.button>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.56 }}
              className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold"
            >
              <span className="font-mono-tabular text-[var(--ink-secondary)]">
                {t("landing.tryPreset")}
              </span>
              {DEMO_PRESETS.map((preset) => (
                <motion.button
                  key={preset.id}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onSelectPresetAndGo(preset)}
                  className="text-[var(--ink-primary)] underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--accent-cobalt)] hover:decoration-[var(--accent-cobalt)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {translatePhrase(preset.label)}
                </motion.button>
              ))}
            </motion.div>
          </div>
        </div>

        {/* 2. SCULPTURAL DEEP FOREST STAGE WITH CONTINUOUS ANIMATED SVG BEZIER FLOW */}
        <motion.div
          initial={{ opacity: 0, y: 28, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
          onMouseEnter={() => setStageHovered(true)}
          onMouseLeave={() => setStageHovered(false)}
          onMouseMove={handleStageMouseMove}
          className="relative mt-4 bg-[var(--ink)] text-[var(--bg)] rounded-3xl overflow-hidden shadow-[0_32px_80px_-22px_color-mix(in_srgb,var(--ink)_40%,transparent)]"
        >
          {/* Ambient Mouse Spotlight */}
          <motion.div
            aria-hidden="true"
            style={{ background: spotlightBg }}
            className="pointer-events-none absolute inset-0 z-0"
          />

          {/* Flush Full-Bleed Stage Top Bar */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-8 lg:px-12 py-4 border-b border-[color-mix(in_srgb,var(--bg)_14%,transparent)] bg-[color-mix(in_srgb,var(--bg)_3%,transparent)]">
            <div className="flex items-center gap-3 text-xs font-mono-tabular text-[var(--ink-muted-dark)]">
              <span className="text-[var(--bg)] font-bold tracking-wide">
                {t("landing.liveAuditFlow")}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t("landing.liveSampleAudit")}</span>
            </div>

            <div role="tablist" aria-label="Sample client message" className="flex flex-wrap gap-2">
              {simSamples.map((sample, idx) => {
                const isActive = idx === simIndex;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSimIndex(idx)}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? "text-[var(--on-primary)]"
                        : "text-[var(--ink-muted-dark)] hover:text-[var(--bg)]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="obsidianSimPill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-[var(--primary)] rounded-full -z-10"
                      />
                    )}
                    {sample.tabLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Interior */}
          <div className="relative px-5 sm:px-8 lg:px-12 py-8 sm:py-10">
            {/* 3D Perspective Grid Floor */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-56 overflow-hidden opacity-60 [mask-image:linear-gradient(to_bottom,transparent,var(--ink)_45%,var(--ink))]"
            >
              <div className="perspective-floor w-full h-[360px]" />
            </div>

            {/* Split Stage: Quote + SVG Bezier Tree (Left) | Circular Readiness Gauge (Right) */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSim.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
              >
                {/* Left 8 cols: Client Message + Animated SVG Bezier Branches with Traveling Pulses */}
                <div className="lg:col-span-8 flex flex-col">
                  <blockquote className="text-lg sm:text-2xl font-medium leading-[1.6] text-[var(--bg)] tracking-tight">
                    &ldquo;
                    {activeSim.segments.map((seg, i) =>
                      seg.tone ? (
                        <motion.mark
                          key={i}
                          initial={{ opacity: 0.25, y: 3, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.32, delay: 0.06 + i * 0.045 }}
                          className={
                            seg.tone === "confirmed"
                              ? "inline-block bg-[color-mix(in_srgb,var(--ok)_28%,transparent)] text-[var(--status-confirmed-on-dark)] border-b-2 border-[var(--ok)] rounded px-1.5 mx-0.5"
                              : "inline-block bg-[color-mix(in_srgb,var(--warn)_24%,transparent)] text-[var(--status-unclear-on-dark)] border-b-2 border-[var(--warn)] rounded px-1.5 mx-0.5"
                          }
                        >
                          {seg.text}
                        </motion.mark>
                      ) : (
                        <span key={i}>{seg.text}</span>
                      )
                    )}
                    &rdquo;
                  </blockquote>

                  {/* Animated SVG Bezier Splines + Traveling Data Pulses */}
                  <div className="hidden md:block w-full my-2" aria-hidden="true">
                    <svg
                      viewBox="0 0 600 76"
                      fill="none"
                      className="w-full h-[72px] overflow-visible"
                    >
                      {/* Base tracks */}
                      <motion.path
                        d="M 300 4 C 300 40, 95 28, 95 68"
                        stroke="var(--ok)"
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.55 }}
                      />
                      <motion.path
                        d="M 300 4 L 300 68"
                        stroke="var(--warn)"
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.45, delay: 0.08 }}
                      />
                      <motion.path
                        d="M 300 4 C 300 40, 505 28, 505 68"
                        stroke="var(--bad)"
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.55, delay: 0.14 }}
                      />

                      {/* Traveling glowing pulses along paths */}
                      <motion.path
                        d="M 300 4 C 300 40, 95 28, 95 68"
                        stroke="var(--status-confirmed-on-dark)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray="16 240"
                        animate={{ strokeDashoffset: [256, 0] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
                      />
                      <motion.path
                        d="M 300 4 L 300 68"
                        stroke="var(--warn)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray="12 120"
                        animate={{ strokeDashoffset: [132, 0] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: "linear", delay: 0.4 }}
                      />
                      <motion.path
                        d="M 300 4 C 300 40, 505 28, 505 68"
                        stroke="var(--status-missing-on-dark)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray="16 240"
                        animate={{ strokeDashoffset: [256, 0] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: "linear", delay: 0.8 }}
                      />

                      <circle cx="95" cy="68" r="3.5" fill="var(--status-confirmed-on-dark)" />
                      <circle cx="300" cy="68" r="3.5" fill="var(--warn)" />
                      <circle cx="505" cy="68" r="3.5" fill="var(--status-missing-on-dark)" />
                    </svg>
                  </div>

                  {/* 3 Output Anchors */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 md:pt-1">
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: 0.1 }}
                    >
                      <div className="font-mono-tabular text-[11px] font-bold text-[var(--status-confirmed-on-dark)] mb-1">
                        {t("landing.anchorConfirmed")}
                      </div>
                      <p className="text-sm text-[var(--bg)] font-medium">{activeSim.confirmedLabel}</p>
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: 0.18 }}
                    >
                      <div className="font-mono-tabular text-[11px] font-bold text-[var(--status-unclear-on-dark)] mb-1">
                        {t("landing.anchorUnclear")}
                      </div>
                      <p className="text-xs font-mono-tabular text-[var(--ink-muted-dark)] leading-relaxed">
                        {activeSim.unclearLabel}
                      </p>
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: 0.26 }}
                    >
                      <div className="font-mono-tabular text-[11px] font-bold text-[var(--status-missing-on-dark)] mb-1">
                        {t("landing.anchorMissing")}
                      </div>
                      <p className="text-xs text-[var(--ink-muted-dark)] leading-relaxed">
                        {activeSim.missingLabel}
                      </p>
                    </motion.div>
                  </div>
                </div>

                {/* Right 4 cols: Rotating Instrument Readiness Gauge + #1 Question */}
                <div className="lg:col-span-4 flex flex-col items-center text-center gap-4 lg:border-l lg:border-[color-mix(in_srgb,var(--bg)_14%,transparent)] lg:pl-8">
                  <CircularReadinessGauge
                    percentage={activeSim.readiness}
                    tbcCount={activeSim.tbcCount}
                  />

                  <div className="text-xs text-[var(--ink-muted-dark)] max-w-xs leading-relaxed">
                    <span className="font-mono-tabular text-[var(--status-confirmed-on-dark)] font-bold block mb-1">
                      {t("landing.priorityQ")}
                    </span>
                    &ldquo;{activeSim.topQuestion}&rdquo;
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onSelectPresetAndGo(DEMO_PRESETS[activeSim.presetIndex])}
                    className="px-4 py-1.5 rounded-full bg-[color-mix(in_srgb,var(--bg)_12%,transparent)] hover:bg-[color-mix(in_srgb,var(--bg)_20%,transparent)] text-xs font-mono-tabular font-bold text-[var(--status-confirmed-on-dark)] hover:text-[var(--bg)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{t("landing.analyzeLive")}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </motion.button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Kinetic Infinite Marquee Strip */}
        <div
          aria-hidden="true"
          className="mt-8 overflow-hidden border-y border-[var(--border-hairline)] py-3 bg-[color-mix(in_srgb,var(--surface)_75%,transparent)] backdrop-blur-sm"
        >
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
            className="flex items-center gap-8 whitespace-nowrap w-max"
          >
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-8">
                {(
                  [
                    "marquee.0",
                    "marquee.1",
                    "marquee.2",
                    "marquee.3",
                    "marquee.4",
                    "marquee.5",
                    "marquee.6",
                    "marquee.7",
                    "marquee.8",
                  ] as TranslationKey[]
                ).map((mKey, idx) => (
                  <span
                    key={`${dup}-${idx}`}
                    className={`text-xs tracking-wider ${
                      idx === 0
                        ? "font-editorial-serif text-sm text-[var(--accent-cobalt)]"
                        : "font-mono-tabular font-semibold text-[var(--ink-secondary)]"
                    }`}
                  >
                    {t(mKey)} <span className="ml-6 text-[var(--line)]">◆</span>
                  </span>
                ))}
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 3. INTERACTIVE BEFORE / AFTER WIPE SCRUBBER */}
      <section id="compare" aria-labelledby="compare-heading" className="flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
          <div>
            <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)] block">
              {t("compare.eyebrow")}
            </span>
            <h2
              id="compare-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-1"
            >
              {t("compare.titleMain")}{" "}
              <span className="font-editorial-serif font-normal text-[var(--ink-secondary)]">
                {t("compare.titleSub")}
              </span>
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">
              {t("compare.desc")}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono-tabular shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setWipePercent(100)}
              className={`px-3.5 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
                wipePercent >= 75
                  ? "bg-[var(--status-missing-text)] text-[var(--on-primary)]"
                  : "editorial-btn-ghost"
              }`}
            >
              {t("compare.beforeBtn")}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setWipePercent(50)}
              className={`px-3.5 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
                wipePercent > 25 && wipePercent < 75
                  ? "bg-[var(--ink)] text-[var(--bg)]"
                  : "editorial-btn-ghost"
              }`}
            >
              50 / 50
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setWipePercent(0)}
              className={`px-3.5 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
                wipePercent <= 25
                  ? "bg-[var(--primary)] text-[var(--on-primary)]"
                  : "editorial-btn-ghost"
              }`}
            >
              {t("compare.afterBtn")}
            </motion.button>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          ref={wipeContainerRef}
          role="slider"
          tabIndex={0}
          aria-label="Drag or use arrow keys to compare a vague client message before and a clear BriefReady brief after"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(wipePercent)}
          onDragStart={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setWipePercent((p) => Math.max(0, Math.round(p - 6)));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setWipePercent((p) => Math.min(100, Math.round(p + 6)));
            } else if (e.key === "Home") {
              e.preventDefault();
              setWipePercent(0);
            } else if (e.key === "End") {
              e.preventDefault();
              setWipePercent(100);
            }
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            isDraggingWipeRef.current = true;
            setIsDraggingWipe(true);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore if synthetic pointer
            }
            updateWipeFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!isDraggingWipeRef.current) return;
            updateWipeFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // ignore
            }
            stopWipeDrag();
          }}
          onPointerCancel={stopWipeDrag}
          onLostPointerCapture={stopWipeDrag}
          className="relative grid select-none touch-none overflow-hidden rounded-2xl shadow-[0_20px_50px_-18px_color-mix(in_srgb,var(--ink)_18%,transparent)] min-h-[320px] sm:min-h-[270px] cursor-ew-resize bg-[var(--surface)]"
        >
          {/* UNDER LAYER: AFTER — CLEAR BRIEFREADY BRIEF */}
          <div className="col-start-1 row-start-1 z-0 p-6 sm:p-10 flex flex-col justify-between gap-5 bg-[var(--surface)] pointer-events-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)]">
                {t("compare.afterBadge")}
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-[var(--status-confirmed-text)]">
                {t("compare.afterReady")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-sm">
              <div>
                <div className="font-mono-tabular text-[11px] font-bold text-[var(--status-confirmed-text)] mb-1">
                  {t("compare.whatToBuild")}
                </div>
                <p className="font-semibold text-[var(--ink-primary)] leading-relaxed">
                  {t("compare.whatToBuildDesc")}
                </p>
              </div>
              <div>
                <div className="font-mono-tabular text-[11px] font-bold text-[var(--status-confirmed-text)] mb-1">
                  {t("compare.budgetDeadline")}
                </div>
                <p className="font-semibold text-[var(--ink-primary)] leading-relaxed">
                  {t("compare.budgetDeadlineDesc")}
                </p>
              </div>
              <div>
                <div className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] mb-1">
                  {t("compare.readyForFl")}
                </div>
                <p className="font-semibold text-[var(--ink-primary)] leading-relaxed">
                  {t("compare.readyForFlDesc")}
                </p>
              </div>
            </div>

            <div className="text-xs font-mono-tabular text-[var(--ink-secondary)]">
              {t("compare.afterFoot")}
            </div>
          </div>

          {/* OVER LAYER: BEFORE — VAGUE CLIENT MESSAGE */}
          <div
            style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
            className={`col-start-1 row-start-1 z-10 p-6 sm:p-10 flex flex-col justify-between gap-5 bg-[var(--status-missing-bg)] text-[var(--status-missing-text)] pointer-events-none ${
              isDraggingWipe ? "" : "transition-[clip-path] duration-300 ease-out"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-tabular text-xs font-bold text-[var(--status-missing-text)]">
                {t("compare.beforeBadge")}
              </span>
              <span className="font-mono-tabular text-xs font-bold text-[var(--status-missing-text)]">
                {t("compare.beforeMissing")}
              </span>
            </div>

            <p className="text-base sm:text-xl font-semibold leading-relaxed max-w-3xl">
              &ldquo;{t("compare.beforeQuote1")}
              <span className="underline decoration-wavy decoration-2 underline-offset-4">
                {t("compare.beforeWord1")}
              </span>
              {t("compare.beforeQuote2")}
              <span className="underline decoration-wavy decoration-2 underline-offset-4">
                {t("compare.beforeWord2")}
              </span>
              {t("compare.beforeQuote3")}
              <span className="underline decoration-wavy decoration-2 underline-offset-4">
                {t("compare.beforeWord3")}
              </span>
              {t("compare.beforeQuote4")}
              <span className="underline decoration-wavy decoration-2 underline-offset-4">
                {t("compare.beforeWord4")}
              </span>
              .&rdquo;
            </p>

            <div className="text-xs font-mono-tabular text-[var(--status-missing-text)]">
              {t("compare.beforeFoot")}
            </div>
          </div>

          {/* Draggable Vertical Scrubber Line */}
          <div
            style={{ left: `clamp(18px, ${wipePercent}%, calc(100% - 18px))` }}
            aria-hidden="true"
            className={`absolute top-0 bottom-0 z-20 -translate-x-1/2 w-[2px] bg-[var(--primary)] pointer-events-none flex items-center justify-center ${
              isDraggingWipe ? "" : "transition-[left] duration-300 ease-out"
            }`}
          >
            <motion.div
              animate={{ scale: isDraggingWipe ? 1.12 : [1, 1.06, 1] }}
              transition={
                isDraggingWipe
                  ? { duration: 0.12 }
                  : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
              }
              className="w-9 h-9 rounded-full bg-[var(--primary)] text-[var(--on-primary)] border-2 border-[var(--surface)] shadow-lg flex items-center justify-center"
            >
              <MoveHorizontal className="w-4 h-4" />
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* 4. FREQUENTLY ASKED QUESTIONS (INCLUDES INTERACTIVE 7-CATEGORY AUDIT) */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="flex flex-col gap-5 pt-6 border-t border-[var(--border-hairline)]"
      >
        <div>
          <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)]">
            {t("faq.eyebrow")}
          </span>
          <h2
            id="faq-heading"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-1"
          >
            {t("faq.title")}
          </h2>
        </div>

        <ol className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {landingFaqs.map((faq, idx) => {
            const isOpen = activeFaqId === faq.id;
            return (
              <li key={faq.id} className="py-4">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setActiveFaqId(isOpen ? null : faq.id)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <div className="flex items-baseline gap-3.5 min-w-0">
                    <span
                      className={`font-editorial-serif text-lg shrink-0 transition-colors ${
                        isOpen ? "text-[var(--accent-cobalt)]" : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <span
                      className={`text-sm sm:text-base font-bold transition-colors ${
                        isOpen
                          ? "text-[var(--accent-cobalt)]"
                          : "text-[var(--ink-primary)] group-hover:text-[var(--accent-cobalt)]"
                      }`}
                    >
                      {faq.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[var(--accent-cobalt)]" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="pl-9 pt-3 pb-1 flex flex-col gap-4">
                        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-3xl">
                          {faq.answer}
                        </p>

                        {faq.includesSevenChecks && (
                          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] p-4 sm:p-5 flex flex-col gap-3">
                            <span className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] uppercase tracking-wide">
                              {t("faq.sevenAuditTitle")}
                            </span>
                            <ol className="divide-y divide-[var(--border-soft)]">
                              {BASELINE_TBC_CATEGORIES.map((cat, catIdx) => {
                                const isCatOpen = activeBaselineIdx === catIdx;
                                const catKey = `base.${catIdx}.cat` as TranslationKey;
                                const riskKey = `base.${catIdx}.risk` as TranslationKey;
                                const qKey = `base.${catIdx}.q` as TranslationKey;
                                return (
                                  <li key={cat.category} className="py-2.5 first:pt-0 last:pb-0">
                                    <button
                                      type="button"
                                      aria-expanded={isCatOpen}
                                      onClick={() => setActiveBaselineIdx(catIdx)}
                                      className="w-full flex items-baseline justify-between gap-3 text-left cursor-pointer group"
                                    >
                                      <div className="flex items-baseline gap-2.5">
                                        <span
                                          className={`font-mono-tabular text-xs font-bold ${
                                            isCatOpen
                                              ? "text-[var(--primary)]"
                                              : "text-[var(--ink-secondary)]"
                                          }`}
                                        >
                                          0{catIdx + 1}
                                        </span>
                                        <span
                                          className={`text-xs sm:text-sm font-bold transition-colors ${
                                            isCatOpen
                                              ? "text-[var(--primary)]"
                                              : "text-[var(--ink-primary)] group-hover:text-[var(--primary)]"
                                          }`}
                                        >
                                          {t(catKey)}
                                        </span>
                                      </div>
                                      <span className="font-mono-tabular text-[11px] text-[var(--ink-secondary)] shrink-0">
                                        {isCatOpen ? t("faq.open") : t("faq.view")}
                                      </span>
                                    </button>

                                    <AnimatePresence initial={false}>
                                      {isCatOpen && (
                                        <motion.div
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: "auto" }}
                                          exit={{ opacity: 0, height: 0 }}
                                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                                          className="overflow-hidden"
                                        >
                                          <div className="pl-7 pt-2 pb-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                            <div>
                                              <span className="font-mono-tabular font-bold text-[var(--status-missing-text)] block mb-0.5">
                                                {t("faq.typicalRisk")}
                                              </span>
                                              <p className="text-[var(--ink-secondary)] leading-relaxed">
                                                {t(riskKey)}
                                              </p>
                                            </div>
                                            <div>
                                              <span className="font-mono-tabular font-bold text-[var(--accent-cobalt)] block mb-0.5">
                                                {t("faq.questionWeAsk")}
                                              </span>
                                              <p className="text-[var(--ink-primary)] font-medium leading-relaxed">
                                                &ldquo;{t(qKey)}&rdquo;
                                              </p>
                                            </div>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </li>
                                );
                              })}
                            </ol>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 5. SLEEK DEEP FOREST ARCHITECTURAL CLOSING BAND */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        aria-label="Start auditing"
        className="relative overflow-hidden rounded-3xl bg-[var(--ink)] text-[var(--bg)] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-[0_24px_60px_-15px_color-mix(in_srgb,var(--ink)_38%,transparent)]"
      >
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, 24, 0], y: [0, -14, 0] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -top-16 -right-12 w-72 h-72 rounded-full bg-[color-mix(in_srgb,var(--primary)_28%,transparent)] blur-3xl"
        />

        <div className="relative z-10">
          <span className="font-mono-tabular text-xs font-bold text-[var(--ink-muted-dark)]">
            {t("landing.closingEyebrow")}
          </span>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight mt-1.5">
            {t("landing.closingMain")}{" "}
            <span className="font-editorial-serif font-normal text-[var(--status-confirmed-on-dark)]">
              {t("landing.closingSub")}
            </span>
          </h2>
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -2, scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          onClick={onGetStarted}
          className="group relative z-10 editorial-btn-primary px-7 py-4 text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer self-start sm:self-auto"
        >
          <span>{t("landing.getStarted")}</span>
          <ArrowRight
            className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden="true"
          />
        </motion.button>
      </motion.section>
    </div>
  );
}
