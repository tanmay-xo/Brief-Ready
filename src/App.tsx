import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import { CLIENT_MAX_CHAR_LIMIT, ClientGuidedFlow } from "./components/ClientGuidedFlow";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { FooterReadme } from "./components/FooterReadme";
import { FreelancerInbox, type FreelancerSharedBrief } from "./components/FreelancerInbox";
import {
  HeaderBar,
  type ActiveRole,
  type HeaderViewMode,
  type PipelineStage,
} from "./components/HeaderBar";
import { HelpDialog } from "./components/HelpDialog";
import { LandingPage } from "./components/LandingPage";
import { LanguageDialog } from "./components/LanguageDialog";
import {
  appendLocalSentBriefQuestion,
  createLocalSentBrief,
  DEMO_FREELANCERS,
  findDemoFreelancerById,
  loadLocalSentBriefs,
  markLocalSentBriefCompleted,
  updateLocalSentBriefStatus,
  type DemoFreelancer,
  type LocalSentBrief,
} from "./lib/demoFreelancers";
import { I18nProvider, useI18n } from "./lib/i18n";
import { maskEmailsAndPhones } from "./lib/piiMask";
import { type DemoPreset } from "./lib/presets";
import { analyzeBriefLocally } from "./lib/ruleDetector";
import { clearWorkspaceState } from "./lib/storage";
import { TRANSLATIONS } from "./lib/translations";
import type { Brief } from "./types/brief";

const CATEGORY_DELIVERABLE_KEYWORDS: Record<string, string[]> = {
  platform: ["platform", "device", "web", "mobile", "ios", "android", "responsive", "browser"],
  page: ["page", "screen", "view", "wireframe", "layout", "landing"],
  core: ["feature", "role", "auth", "user", "order", "payment", "flow", "scope", "core"],
  content: ["content", "asset", "copy", "brand", "logo", "image", "handover"],
  deadline: ["deadline", "timeline", "launch", "schedule", "milestone", "delivery"],
  budget: ["budget", "payment", "deposit", "invoice", "pricing", "milestone"],
  acceptance: ["acceptance", "sign-off", "signoff", "testing", "qa", "review", "done"],
};

function findMatchingDeliverableIndices(
  category: string,
  deliverables: Brief["deliverables"]
): number[] {
  const catLower = category.toLowerCase();
  let keywords: string[] = [];
  for (const [key, list] of Object.entries(CATEGORY_DELIVERABLE_KEYWORDS)) {
    if (catLower.includes(key)) {
      keywords = list;
      break;
    }
  }
  if (keywords.length === 0) {
    keywords = catLower.split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  }

  const matched: number[] = [];
  deliverables.forEach((d, idx) => {
    if (d.status !== "TBC_CHECKPOINT") return;
    const labelLower = d.label.toLowerCase();
    if (keywords.some((kw) => labelLower.includes(kw))) {
      matched.push(idx);
    }
  });

  if (matched.length === 0) {
    const firstTbc = deliverables.findIndex((d) => d.status === "TBC_CHECKPOINT");
    if (firstTbc !== -1) {
      matched.push(firstTbc);
    }
  }

  return matched;
}

function AppContent() {
  const { setLanguage, t, translatePhrase } = useI18n();
  const [activeRole, setActiveRole] = useState<ActiveRole>(() =>
    window.location.pathname.toLowerCase().startsWith("/freelancer")
      ? "freelancer"
      : "client"
  );
  const [viewMode, setViewMode] = useState<HeaderViewMode>(() => {
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith("/freelancer") || path.startsWith("/client")) {
      return "workspace";
    }
    return "landing";
  });

  const [freelancerView, setFreelancerView] = useState<"inbox" | "dashboard">("inbox");

  // LocalStorage-backed sent briefs shared between Client & Freelancer views in the same browser
  const [localSentBriefs, setLocalSentBriefs] = useState<LocalSentBrief[]>(() =>
    loadLocalSentBriefs()
  );
  const [sentBriefLocalId, setSentBriefLocalId] = useState<string | null>(null);
  const [activeDemoFreelancerId, setActiveDemoFreelancerId] = useState<string>(
    () => loadLocalSentBriefs()[0]?.freelancerId ?? DEMO_FREELANCERS[0].id
  );

  const [draftInput, setDraftInput] = useState<string>("");
  const [replies, setReplies] = useState<string[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [manualBanner, setManualBanner] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSendingToFreelancer, setIsSendingToFreelancer] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { type: "reset" }
    | { type: "preset"; preset: DemoPreset }
    | null
  >(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const activeSentRecord = useMemo<LocalSentBrief | null>(
    () => localSentBriefs.find((item) => item.id === sentBriefLocalId) ?? null,
    [localSentBriefs, sentBriefLocalId]
  );

  const sentToFreelancer =
    activeSentRecord !== null && activeSentRecord.status !== "Declined";

  // Sync localSentBriefs if updated in another browser tab
  useEffect(() => {
    const onStorage = () => {
      setLocalSentBriefs(loadLocalSentBriefs());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Clear any legacy saved draft on load so Client view always starts fresh
  useEffect(() => {
    clearWorkspaceState();
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const { currentStage, completedStages } = useMemo(() => {
    const completed = new Set<PipelineStage>();
    let current: PipelineStage = 1;

    if (sentToFreelancer) {
      completed.add(1);
      completed.add(2);
      completed.add(3);
      current = 3;
    } else if (brief) {
      completed.add(1);
      current = 2;
    }

    return { currentStage: current, completedStages: completed };
  }, [brief, sentToFreelancer]);

  const handleGoLanding = useCallback(() => {
    setViewMode("landing");
    window.history.replaceState(null, "", "/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleSelectRole = useCallback((nextRole: ActiveRole) => {
    const latestLocal = loadLocalSentBriefs();
    setLocalSentBriefs(latestLocal);

    if (nextRole === "client") {
      setBrief(null);
      setReplies([]);
      setDraftInput("");
      setInputError(null);
      setManualBanner(null);
      setSentBriefLocalId(null);
      clearWorkspaceState();
    } else if (nextRole === "freelancer") {
      setFreelancerView("inbox");
      if (latestLocal.length > 0) {
        setActiveDemoFreelancerId((currentId) => {
          const currentHasBriefs = latestLocal.some(
            (item) => item.freelancerId === currentId
          );
          return currentHasBriefs ? currentId : latestLocal[0].freelancerId;
        });
      }
    }

    setActiveRole(nextRole);
    setViewMode("workspace");
    window.history.replaceState(
      null,
      "",
      nextRole === "freelancer" ? "/freelancer" : "/client"
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleGetStarted = useCallback(() => {
    handleSelectRole("client");
  }, [handleSelectRole]);

  const handleAnalyze = () => {
    const trimmed = draftInput.trim();
    if (!trimmed) {
      setInputError(t("app.errEmpty"));
      return;
    }
    if (trimmed.length > CLIENT_MAX_CHAR_LIMIT) {
      setInputError(
        t("app.errMax", { max: CLIENT_MAX_CHAR_LIMIT.toLocaleString() })
      );
      return;
    }

    setInputError(null);
    setManualBanner(null);
    setIsAnalyzing(false);
    setSentBriefLocalId(null);

    const pii = maskEmailsAndPhones(trimmed);
    const sanitizedText = pii.maskedText;
    if (pii.totalMasked > 0) {
      setDraftInput(sanitizedText);
      showToast(
        t("app.toastMasked", { emails: pii.emailCount, phones: pii.phoneCount })
      );
    }

    const generatedBrief = analyzeBriefLocally(sanitizedText);
    setBrief(generatedBrief);
    setReplies([]);
  };

  const handleSendBriefToFreelancer = useCallback(
    async (selectedFreelancer: DemoFreelancer) => {
      if (!brief) return;
      setIsSendingToFreelancer(true);

      try {
        const { record, all } = createLocalSentBrief({
          brief,
          freelancer: selectedFreelancer,
          clientName: "Client",
        });
        setLocalSentBriefs(all);
        setSentBriefLocalId(record.id);
        setActiveDemoFreelancerId(selectedFreelancer.id);
        showToast(t("app.toastSent", { name: selectedFreelancer.name }));
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t("app.toastSendErr")
        );
      } finally {
        setIsSendingToFreelancer(false);
      }
    },
    [brief, showToast, t]
  );

  const activeFreelancer = useMemo<DemoFreelancer>(
    () => findDemoFreelancerById(activeDemoFreelancerId) ?? DEMO_FREELANCERS[0],
    [activeDemoFreelancerId]
  );

  const briefCountsByFreelancer = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const fl of DEMO_FREELANCERS) counts[fl.id] = 0;
    for (const item of localSentBriefs) {
      counts[item.freelancerId] = (counts[item.freelancerId] ?? 0) + 1;
    }
    return counts;
  }, [localSentBriefs]);

  // Show incoming briefs addressed to the selected demo freelancer from shared localStorage
  const freelancerBriefs = useMemo<FreelancerSharedBrief[]>(
    () =>
      localSentBriefs
        .filter((item) => item.freelancerId === activeFreelancer.id)
        .map((item) => ({
          id: item.id,
          title: item.title,
          clientLabel: item.clientName || "Client",
          sharedAt: item.sentAt,
          stage: item.stage,
          deliveryStatus: item.status,
          addressedToId: item.freelancerId,
          addressedToName: item.freelancerName,
          isDemo: true,
          replies: [],
          brief: item.brief,
        })),
    [activeFreelancer.id, localSentBriefs]
  );

  const handleFreelancerOpenBrief = useCallback(
    (briefId: string) => {
      const updated = updateLocalSentBriefStatus(briefId, "Viewed");
      setLocalSentBriefs(updated);
    },
    []
  );

  const handleFreelancerAcceptBrief = useCallback(
    async (briefId: string) => {
      const updated = updateLocalSentBriefStatus(briefId, "Accepted");
      setLocalSentBriefs(updated);
      showToast(t("app.toastAccepted"));
    },
    [showToast, t]
  );

  const handleFreelancerDeclineBrief = useCallback(
    async (briefId: string) => {
      const updated = updateLocalSentBriefStatus(briefId, "Declined");
      setLocalSentBriefs(updated);
      showToast(t("app.toastDeclined"));
    },
    [showToast, t]
  );

  const handleFreelancerCompleteBrief = useCallback(
    async (briefId: string) => {
      const updated = markLocalSentBriefCompleted(briefId);
      setLocalSentBriefs(updated);
      showToast(t("app.toastCompleted"));
    },
    [showToast, t]
  );

  const handleFreelancerAskQuestion = useCallback(
    async (briefId: string, questionText: string) => {
      const updated = appendLocalSentBriefQuestion(briefId, questionText);
      setLocalSentBriefs(updated);
      showToast(t("app.toastQuestion"));
    },
    [showToast, t]
  );

  const applyPreset = (preset: DemoPreset) => {
    setBrief(null);
    setReplies([]);
    setDraftInput(preset.text);
    setInputError(null);
    setManualBanner(null);
    setSentBriefLocalId(null);
    setActiveRole("client");
    setViewMode("workspace");
    window.history.replaceState(null, "", "/client");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectPreset = (preset: DemoPreset) => {
    if (brief) {
      setPendingConfirm({ type: "preset", preset });
      return;
    }
    applyPreset(preset);
  };

  const handleResetConfirmed = () => {
    setBrief(null);
    setReplies([]);
    setDraftInput("");
    setInputError(null);
    setManualBanner(null);
    setSentBriefLocalId(null);
    clearWorkspaceState();
    setPendingConfirm(null);
  };

  const handleAnswerUnclear = (id: string, answer: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        unclear: prev.unclear.map((u) =>
          u.id === id ? { ...u, clarification: answer } : u
        ),
      };
    });
  };

  const handleResolveMissing = (id: string, answer: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      const target = prev.missing.find((m) => m.id === id);
      if (!target) return prev;

      const updatedMissing = prev.missing.map((m) =>
        m.id === id ? { ...m, answer, resolved: true } : m
      );

      const indicesToPromote = findMatchingDeliverableIndices(
        target.category,
        prev.deliverables
      );
      const indexSet = new Set(indicesToPromote);
      const updatedDeliverables = prev.deliverables.map((d, idx) =>
        indexSet.has(idx) ? { ...d, status: "CONFIRMED" as const } : d
      );

      return {
        ...prev,
        missing: updatedMissing,
        deliverables: updatedDeliverables,
      };
    });
  };

  const isFreelancerActive =
    viewMode === "workspace" && activeRole === "freelancer";

  return (
    <div className="min-h-screen flex flex-col blueprint-grid text-[var(--ink-primary)]">
      <HeaderBar
        viewMode={viewMode}
        activeRole={activeRole}
        freelancerView={freelancerView}
        onChangeFreelancerView={(nextView) => {
          setFreelancerView(nextView);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        currentStage={currentStage}
        completedStages={completedStages}
        onGoLanding={handleGoLanding}
        onSelectRole={handleSelectRole}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenLanguage={() => setLanguageOpen(true)}
      />

      <main
        className={`flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 flex flex-col gap-6 ${
          viewMode === "landing" ? "pt-0 pb-6 sm:pb-8" : "py-6 sm:py-8"
        }`}
      >
        <AnimatePresence mode="wait">
          {viewMode === "landing" ? (
            <motion.div
              key="landing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <LandingPage
                onGetStarted={handleGetStarted}
                onSelectPresetAndGo={handleSelectPreset}
              />
            </motion.div>
          ) : isFreelancerActive ? (
            /* FREELANCER VIEW (DEMO): Read-only incoming briefs + Accept / Ask a question */
            <motion.div
              key={`freelancer-${freelancerView}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <FreelancerInbox
                briefs={freelancerBriefs}
                totalBriefCount={localSentBriefs.length}
                busyBriefId={null}
                activeView={freelancerView}
                activeFreelancer={activeFreelancer}
                canSwitchDemoFreelancer={true}
                briefCountsByFreelancer={briefCountsByFreelancer}
                onSwitchDemoFreelancer={setActiveDemoFreelancerId}
                onSwitchToClientView={() => handleSelectRole("client")}
                onChangeView={setFreelancerView}
                onOpenBriefStatus={handleFreelancerOpenBrief}
                onAcceptBrief={handleFreelancerAcceptBrief}
                onDeclineBrief={handleFreelancerDeclineBrief}
                onCompleteBrief={handleFreelancerCompleteBrief}
                onAskClientQuestion={handleFreelancerAskQuestion}
              />
            </motion.div>
          ) : (
            /* CLIENT VIEW: Direct guided brief flow — no login required */
            <motion.div
              key="client-workspace"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-6"
            >
              <ClientGuidedFlow
                draftInput={draftInput}
                onDraftChange={(val) => {
                  setDraftInput(val);
                  if (inputError) setInputError(null);
                }}
                brief={brief}
                isAnalyzing={isAnalyzing}
                isSending={isSendingToFreelancer}
                sentRecord={activeSentRecord}
                inputError={inputError}
                manualBanner={manualBanner}
                onAnalyze={handleAnalyze}
                onSelectPreset={handleSelectPreset}
                onRequestReset={() => {
                  if (brief || draftInput.trim()) {
                    setPendingConfirm({ type: "reset" });
                  } else {
                    handleResetConfirmed();
                  }
                }}
                onAnswerUnclear={handleAnswerUnclear}
                onAnswerMissing={handleResolveMissing}
                onSendToFreelancer={handleSendBriefToFreelancer}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {!isFreelancerActive && <FooterReadme />}

      {!isFreelancerActive && (
        <ConfirmDialog
          open={pendingConfirm !== null}
          title={
            pendingConfirm?.type === "preset"
              ? t("confirm.presetTitle", {
                  label: translatePhrase(pendingConfirm.preset.label),
                })
              : t("confirm.resetTitle")
          }
          description={
            pendingConfirm?.type === "preset"
              ? t("confirm.presetDesc")
              : t("confirm.resetDesc")
          }
          confirmLabel={
            pendingConfirm?.type === "preset"
              ? t("confirm.presetBtn")
              : t("confirm.resetBtn")
          }
          onCancel={() => setPendingConfirm(null)}
          onConfirm={() => {
            if (pendingConfirm?.type === "preset") {
              applyPreset(pendingConfirm.preset);
              setPendingConfirm(null);
            } else {
              handleResetConfirmed();
            }
          }}
        />
      )}

      {!isFreelancerActive && (
        <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      )}

      <LanguageDialog
        open={languageOpen}
        onClose={() => setLanguageOpen(false)}
        onSelectLanguage={(opt) => {
          setLanguage(opt.code);
          const nextTemplate = TRANSLATIONS[opt.code]["lang.switchedToast"];
          showToast(nextTemplate.replace("{name}", opt.nativeName));
        }}
      />

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.18 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 editorial-surface px-4 py-3 bg-[var(--ink)] text-[var(--bg)] flex items-center gap-2 text-xs sm:text-sm font-semibold max-w-[90vw]"
          >
            <CheckCircle2
              className="w-4 h-4 text-[var(--status-confirmed-on-dark)] shrink-0"
              aria-hidden="true"
            />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  );
}
