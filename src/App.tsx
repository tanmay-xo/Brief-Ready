import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import { CLIENT_MAX_CHAR_LIMIT, ClientGuidedFlow } from "./components/ClientGuidedFlow";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { DemoLoginModal, type DemoAccountInfo } from "./components/DemoLoginModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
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
  appendClientRequestHistory,
  loadClientRequestHistory,
  syncClientHistoryStatusByLocalId,
  type ClientRequestHistoryItem,
} from "./lib/clientHistory";
import {
  claimAndOpenBriefByCode,
  extractShareCode,
  publishCloudBrief,
  subscribeToClientBriefs,
  subscribeToFreelancerInbox,
  subscribeToSingleCloudBrief,
  type CloudBriefStage,
  type CloudSharedBrief,
} from "./lib/cloudBriefSync";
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
import {
  signInWithGoogle,
  signOutFirebase,
  subscribeToAuth,
} from "./lib/firebase";
import { I18nProvider, useI18n } from "./lib/i18n";
import { validateProjectRequest } from "./lib/inputValidation";
import { maskEmailsAndPhones } from "./lib/piiMask";
import { type DemoPreset } from "./lib/presets";
import { analyzeBriefLocally } from "./lib/ruleDetector";
import { clearWorkspaceState } from "./lib/storage";
import { TRANSLATIONS } from "./lib/translations";
import type { Brief, ProjectStage } from "./types/brief";

function parseInitialShareCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramCode = params.get("code");
    if (paramCode) return extractShareCode(paramCode);
    const pathMatch = window.location.pathname.match(/\/brief\/([A-Za-z0-9-]{4,24})/i);
    if (pathMatch) return extractShareCode(pathMatch[1]);
  } catch {
    // Ignore malformed URL
  }
  return null;
}

function mapCloudStageToProjectStage(stage: CloudBriefStage): ProjectStage {
  if (stage === "DELIVERED") return "DELIVERED";
  if (stage === "CHANGE_REQUESTED") return "CHANGE_REQUESTED";
  if (stage === "ACCEPTED" || stage === "IN_PROGRESS") return "IN_PROGRESS";
  return "MATCHED";
}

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
  const initialUrlCode = useMemo(() => parseInitialShareCodeFromUrl(), []);

  const [activeRole, setActiveRole] = useState<ActiveRole>(() =>
    initialUrlCode || window.location.pathname.toLowerCase().startsWith("/freelancer")
      ? "freelancer"
      : "client"
  );
  const [viewMode, setViewMode] = useState<HeaderViewMode>(() => {
    if (initialUrlCode) return "workspace";
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith("/freelancer") || path.startsWith("/client")) {
      return "workspace";
    }
    return "landing";
  });

  const [freelancerView, setFreelancerView] = useState<"inbox" | "dashboard">("inbox");

  // Firebase Auth + Real-Time Cross-Device Firestore State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudFreelancerBriefs, setCloudFreelancerBriefs] = useState<CloudSharedBrief[]>([]);
  const [cloudClientBriefs, setCloudClientBriefs] = useState<CloudSharedBrief[]>([]);
  const [claimedBriefFallback, setClaimedBriefFallback] = useState<CloudSharedBrief | null>(null);
  const [activeClientShareCode, setActiveClientShareCode] = useState<string | null>(null);
  const [activeClientCloudBrief, setActiveClientCloudBrief] = useState<CloudSharedBrief | null>(null);
  const [pendingShareCode, setPendingShareCode] = useState<string | null>(initialUrlCode);
  const [initialOpenBriefId, setInitialOpenBriefId] = useState<string | null>(null);
  const [isPublishingLive, setIsPublishingLive] = useState(false);
  const [isOpeningCode, setIsOpeningCode] = useState(false);
  const [codeLookupError, setCodeLookupError] = useState<string | null>(null);
  const autoClaimedRef = useRef<string | null>(null);

  // LocalStorage-backed sent briefs shared between Client & Freelancer views in the same browser
  const [localSentBriefs, setLocalSentBriefs] = useState<LocalSentBrief[]>(() =>
    loadLocalSentBriefs()
  );
  const [clientRequestHistory, setClientRequestHistory] = useState<ClientRequestHistoryItem[]>(
    () => loadClientRequestHistory()
  );
  const [postSendPromptItemId, setPostSendPromptItemId] = useState<string | null>(null);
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
  const [demoSession, setDemoSession] = useState<DemoAccountInfo | null>(null);
  const [loginModalRole, setLoginModalRole] = useState<ActiveRole | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { type: "reset" }
    | { type: "preset"; preset: DemoPreset }
    | null
  >(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudFreelancerBriefs([]);
        setCloudClientBriefs([]);
        setActiveClientCloudBrief(null);
        setActiveClientShareCode(null);
        setClaimedBriefFallback(null);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to Freelancer Inbox & Client's Published Live Briefs once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const unsubInbox = subscribeToFreelancerInbox(
      firebaseUser.uid,
      (items) => setCloudFreelancerBriefs(items),
      (err) => showToast(err.message)
    );
    const unsubClient = subscribeToClientBriefs(
      firebaseUser.uid,
      (items) => setCloudClientBriefs(items),
      (err) => showToast(err.message)
    );
    return () => {
      unsubInbox();
      unsubClient();
    };
  }, [authReady, firebaseUser?.uid, showToast]);

  // Subscribe to the currently open Client live brief for instant stage/status sync
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeClientShareCode) return;
    const unsub = subscribeToSingleCloudBrief(
      activeClientShareCode,
      (updated) => {
        if (updated) {
          setActiveClientCloudBrief(updated);
        }
      },
      (err) => showToast(err.message)
    );
    return unsub;
  }, [authReady, firebaseUser, activeClientShareCode, showToast]);

  const handleSignInGoogle = useCallback(async (): Promise<User | null> => {
    try {
      const user = await signInWithGoogle();
      return user;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not sign in with Google."
      );
      return null;
    }
  }, [showToast]);

  const handleSignOutGoogle = useCallback(async () => {
    try {
      await signOutFirebase();
      showToast(t("live.signOut"));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not sign out right now."
      );
    }
  }, [showToast, t]);

  const handleOpenBriefByCode = useCallback(
    async (rawInput: string) => {
      setCodeLookupError(null);
      setIsOpeningCode(true);
      try {
        let user = firebaseUser;
        if (!user) {
          user = await handleSignInGoogle();
        }
        if (!user) {
          return;
        }
        const res = await claimAndOpenBriefByCode({ rawCode: rawInput, user });
        if (res.error || !res.brief) {
          setCodeLookupError(res.error ?? "Could not open brief.");
          return;
        }
        setClaimedBriefFallback(res.brief);
        setInitialOpenBriefId(res.brief.shareCode);
        setPendingShareCode(null);
        setActiveRole("freelancer");
        setViewMode("workspace");
        setFreelancerView("inbox");
        window.history.replaceState(null, "", "/freelancer");
        showToast(t("live.claimedToast", { code: res.brief.shareCode }));
      } catch (err) {
        setCodeLookupError(
          err instanceof Error ? err.message : "Could not open brief."
        );
      } finally {
        setIsOpeningCode(false);
      }
    },
    [firebaseUser, handleSignInGoogle, showToast, t]
  );

  // Auto-open a shared link (?code=BR-XXXXXX or /brief/BR-XXXXXX) once signed in
  useEffect(() => {
    if (!authReady || !firebaseUser || !pendingShareCode) return;
    if (autoClaimedRef.current === pendingShareCode) return;
    autoClaimedRef.current = pendingShareCode;
    void handleOpenBriefByCode(pendingShareCode);
  }, [authReady, firebaseUser, pendingShareCode, handleOpenBriefByCode]);

  const handlePublishLiveBrief = useCallback(
    async (preferredFreelancerName?: string) => {
      if (!brief) return;
      setIsPublishingLive(true);
      try {
        let user = firebaseUser;
        if (!user) {
          user = await handleSignInGoogle();
        }
        if (!user) return;
        const created = await publishCloudBrief({
          brief,
          user,
          freelancerName: preferredFreelancerName,
        });
        setActiveClientShareCode(created.shareCode);
        setActiveClientCloudBrief(created);
        const { item: historyItem, all: allHistory } = appendClientRequestHistory({
          id: `live-${created.shareCode}`,
          title: created.title,
          sentToName: created.freelancerName || created.shareCode,
          mode: "live",
          shareCode: created.shareCode,
          status: created.deliveryStatus,
          brief: created.brief,
          sentAt: created.createdAt,
        });
        setClientRequestHistory(allHistory);
        setPostSendPromptItemId(historyItem.id);
        showToast(t("live.publishedToast", { code: created.shareCode }));
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t("app.toastSendErr")
        );
      } finally {
        setIsPublishingLive(false);
      }
    },
    [brief, firebaseUser, handleSignInGoogle, showToast, t]
  );

  const handleSelectClientCloudBrief = useCallback((cloudBrief: CloudSharedBrief) => {
    setBrief(cloudBrief.brief);
    setDraftInput(cloudBrief.brief.original);
    setReplies([]);
    setInputError(null);
    setManualBanner(null);
    setSentBriefLocalId(null);
    setActiveClientShareCode(cloudBrief.shareCode);
    setActiveClientCloudBrief(cloudBrief);
    setActiveRole("client");
    setViewMode("workspace");
    window.history.replaceState(null, "", "/client");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const activeSentRecord = useMemo<LocalSentBrief | null>(
    () => localSentBriefs.find((item) => item.id === sentBriefLocalId) ?? null,
    [localSentBriefs, sentBriefLocalId]
  );

  const sentToFreelancer =
    (activeSentRecord !== null && activeSentRecord.status !== "Declined") ||
    activeClientCloudBrief !== null;

  // Sync localSentBriefs & clientRequestHistory if updated in another browser tab
  useEffect(() => {
    const onStorage = () => {
      setLocalSentBriefs(loadLocalSentBriefs());
      setClientRequestHistory(loadClientRequestHistory());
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

    if (nextRole === "freelancer") {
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
    if (demoSession?.role === "client") {
      handleSelectRole("client");
      return;
    }
    setLoginModalRole("client");
  }, [demoSession, handleSelectRole]);

  const handleOpenFreelancerDemo = useCallback(() => {
    if (demoSession?.role === "freelancer") {
      handleSelectRole("freelancer");
      return;
    }
    setLoginModalRole("freelancer");
  }, [demoSession, handleSelectRole]);

  const handleDemoLoginSuccess = useCallback(
    (account: DemoAccountInfo) => {
      setDemoSession(account);
      setLoginModalRole(null);
      showToast(t("login.toastSignedIn", { name: account.name }));
      handleSelectRole(account.role);
    },
    [handleSelectRole, showToast, t]
  );

  const handleDemoSignOut = useCallback(() => {
    setDemoSession(null);
    setLoginModalRole(null);
    handleGoLanding();
    showToast(t("login.toastSignedOut"));
  }, [handleGoLanding, showToast, t]);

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

    const validation = validateProjectRequest(trimmed);
    if (!validation.valid) {
      if (validation.reason === "gibberish_words" && validation.flaggedWords.length > 0) {
        const formatted = validation.flaggedWords.map((w) => `“${w}”`).join(", ");
        setInputError(t("app.errGibberishWords", { words: formatted }));
      } else if (validation.reason === "too_short") {
        setInputError(t("app.errTooShort"));
      } else {
        setInputError(t("app.errMeaningless"));
      }
      return;
    }

    setInputError(null);
    setManualBanner(null);
    setIsAnalyzing(false);
    setSentBriefLocalId(null);
    setActiveClientShareCode(null);
    setActiveClientCloudBrief(null);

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
        const { item: historyItem, all: allHistory } = appendClientRequestHistory({
          id: `demo-${record.id}`,
          title: record.title,
          sentToName: selectedFreelancer.name,
          mode: "demo",
          localBriefId: record.id,
          status: record.status,
          brief: record.brief,
          sentAt: record.sentAt,
        });
        setClientRequestHistory(allHistory);
        setPostSendPromptItemId(historyItem.id);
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

  // Merge live cross-device Firestore briefs first, followed by local demo briefs
  const freelancerBriefs = useMemo<FreelancerSharedBrief[]>(() => {
    const cloudMap = new Map<string, CloudSharedBrief>();
    for (const cb of cloudFreelancerBriefs) {
      cloudMap.set(cb.shareCode, cb);
    }
    if (claimedBriefFallback && !cloudMap.has(claimedBriefFallback.shareCode)) {
      cloudMap.set(claimedBriefFallback.shareCode, claimedBriefFallback);
    }

    const liveItems: FreelancerSharedBrief[] = Array.from(cloudMap.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((item) => ({
        id: item.shareCode,
        title: item.title,
        clientLabel: item.clientName || "Client",
        sharedAt: item.createdAt,
        stage: mapCloudStageToProjectStage(item.stage),
        deliveryStatus: item.deliveryStatus,
        addressedToName:
          item.freelancerName ||
          firebaseUser?.displayName ||
          activeFreelancer.name,
        isDemo: false,
        shareCode: item.shareCode,
        cloudBrief: item,
        replies: [],
        brief: item.brief,
      }));

    const localItems: FreelancerSharedBrief[] = localSentBriefs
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
      }));

    return [...liveItems, ...localItems];
  }, [
    activeFreelancer.id,
    activeFreelancer.name,
    claimedBriefFallback,
    cloudFreelancerBriefs,
    firebaseUser?.displayName,
    localSentBriefs,
  ]);

  const handleFreelancerOpenBrief = useCallback((briefId: string) => {
    if (briefId.startsWith("BR-")) return;
    const updated = updateLocalSentBriefStatus(briefId, "Viewed");
    setLocalSentBriefs(updated);
    const matched = updated.find((item) => item.id === briefId);
    if (matched) {
      setClientRequestHistory(syncClientHistoryStatusByLocalId(briefId, matched.status));
    }
  }, []);

  const handleFreelancerAcceptBrief = useCallback(
    async (briefId: string) => {
      const updated = updateLocalSentBriefStatus(briefId, "Accepted");
      setLocalSentBriefs(updated);
      setClientRequestHistory(syncClientHistoryStatusByLocalId(briefId, "Accepted"));
      showToast(t("app.toastAccepted"));
    },
    [showToast, t]
  );

  const handleFreelancerDeclineBrief = useCallback(
    async (briefId: string) => {
      const updated = updateLocalSentBriefStatus(briefId, "Declined");
      setLocalSentBriefs(updated);
      setClientRequestHistory(syncClientHistoryStatusByLocalId(briefId, "Declined"));
      showToast(t("app.toastDeclined"));
    },
    [showToast, t]
  );

  const handleFreelancerCompleteBrief = useCallback(
    async (briefId: string) => {
      const updated = markLocalSentBriefCompleted(briefId);
      setLocalSentBriefs(updated);
      setClientRequestHistory(syncClientHistoryStatusByLocalId(briefId, "Completed"));
      showToast(t("app.toastCompleted"));
    },
    [showToast, t]
  );

  const handleOpenHistoryBrief = useCallback(
    (item: ClientRequestHistoryItem) => {
      setPostSendPromptItemId(null);
      if (item.mode === "live" && item.shareCode) {
        const matchedCloud = cloudClientBriefs.find(
          (cb) => cb.shareCode === item.shareCode
        );
        if (matchedCloud) {
          handleSelectClientCloudBrief(matchedCloud);
          return;
        }
      }
      setBrief(item.brief);
      setDraftInput(item.originalRequest);
      setReplies([]);
      setInputError(null);
      setManualBanner(null);
      setActiveClientShareCode(item.shareCode ?? null);
      setActiveClientCloudBrief(null);
      const matchedLocal = item.localBriefId
        ? localSentBriefs.find((lb) => lb.id === item.localBriefId)
        : null;
      setSentBriefLocalId(matchedLocal ? matchedLocal.id : null);
      setActiveRole("client");
      setViewMode("workspace");
      window.history.replaceState(null, "", "/client");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [cloudClientBriefs, handleSelectClientCloudBrief, localSentBriefs]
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
    setActiveClientShareCode(null);
    setActiveClientCloudBrief(null);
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
    setActiveClientShareCode(null);
    setActiveClientCloudBrief(null);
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
        demoUserName={demoSession?.name ?? null}
        onSignOutDemo={handleDemoSignOut}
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
                onOpenFreelancerDemo={handleOpenFreelancerDemo}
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
                totalBriefCount={localSentBriefs.length + cloudFreelancerBriefs.length}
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
                firebaseUser={firebaseUser}
                initialOpenBriefId={initialOpenBriefId}
                onClearInitialOpenBriefId={() => setInitialOpenBriefId(null)}
                pendingShareCode={pendingShareCode}
                isOpeningCode={isOpeningCode}
                codeLookupError={codeLookupError}
                onOpenBriefByCode={handleOpenBriefByCode}
                onSignInGoogle={handleSignInGoogle}
                onSignOutGoogle={handleSignOutGoogle}
                onNotify={showToast}
              />
            </motion.div>
          ) : (
            /* CLIENT VIEW: Direct guided brief flow — no login required for drafting */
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
                firebaseUser={firebaseUser}
                activeCloudBrief={activeClientCloudBrief}
                clientCloudBriefs={cloudClientBriefs}
                isPublishingLive={isPublishingLive}
                onPublishLiveBrief={handlePublishLiveBrief}
                onSelectClientCloudBrief={handleSelectClientCloudBrief}
                onSignInGoogle={handleSignInGoogle}
                onSignOutGoogle={handleSignOutGoogle}
                onNotify={showToast}
                clientHistory={clientRequestHistory}
                postSendPromptItemId={postSendPromptItemId}
                onDismissPostSendPrompt={() => setPostSendPromptItemId(null)}
                onGoHome={() => {
                  setPostSendPromptItemId(null);
                  handleGoLanding();
                }}
                onOpenFreelancerInbox={() => {
                  setPostSendPromptItemId(null);
                  handleSelectRole("freelancer");
                }}
                onSelectHistoryItem={handleOpenHistoryBrief}
                onStartNewRequest={() => {
                  setPostSendPromptItemId(null);
                  handleResetConfirmed();
                }}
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

      <DemoLoginModal
        open={loginModalRole !== null}
        initialRole={loginModalRole ?? "client"}
        onClose={() => setLoginModalRole(null)}
        onSuccess={handleDemoLoginSuccess}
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
    <ErrorBoundary>
      <I18nProvider>
        <AppContent />
      </I18nProvider>
    </ErrorBoundary>
  );
}
