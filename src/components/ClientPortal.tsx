import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  GitCompare,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareWarning,
  Plus,
  Shield,
  Sparkles,
  Upload,
  UserCheck,
} from "lucide-react";
import {
  createSharedBrief,
  joinBriefWithCode,
  matchFreelancer,
  submitChangeRequest,
  transitionBriefStage,
  updateSharedBrief,
} from "../lib/authApi";
import { mergeBriefWithReply } from "../lib/briefBuilder";
import {
  downloadMarkdownFile,
  formatBriefMarkdown,
  formatClientQuestions,
  formatFullBriefText,
} from "../lib/exportFormatters";
import { maskEmailsAndPhones } from "../lib/piiMask";
import { createId, DEMO_PRESETS } from "../lib/presets";
import { analyzeBriefLocally } from "../lib/ruleDetector";
import { calculateReadiness } from "../lib/readiness";
import type { ActiveHighlight, AuthUser, SharedBriefRecord } from "../types/brief";
import { ContradictionPanel } from "./ContradictionPanel";
import { EvidencePane, MAX_CHAR_LIMIT } from "./EvidencePane";
import { ScopeRiskRadar } from "./ScopeRiskRadar";
import { VagueChatbot } from "./VagueChatbot";
import { WorkspaceCards } from "./WorkspaceCards";

interface ClientPortalProps {
  user: AuthUser;
  token: string;
  briefs: SharedBriefRecord[];
  onBriefCreated: (created: SharedBriefRecord) => void;
  onBriefUpdated: (updated: SharedBriefRecord) => void;
  onBriefJoined: (joined: SharedBriefRecord) => void;
  onNotify: (msg: string) => void;
}

const SKILL_OPTIONS = [
  "Web App",
  "Mobile App",
  "Frontend",
  "Full-Stack",
  "UI Design",
  "Payments",
  "AI Integration",
];

const PLATFORM_OPTIONS = [
  "Responsive Web",
  "Mobile App (iOS + Android)",
  "Web + Admin Dashboard",
];

const BUDGET_OPTIONS = [
  "$500 – $1,500",
  "$500 – $3,000",
  "$3,000 – $8,000",
  "$8,000+",
];

const STAGE_LABEL: Record<SharedBriefRecord["stage"], string> = {
  DRAFT: "01. DRAFT BRIEF",
  MATCHED: "02. MATCHED TO FREELANCER",
  IN_PROGRESS: "03. FREELANCER WORKING",
  DELIVERED: "04. WORK DELIVERED",
  CHANGE_REQUESTED: "05. CHANGE REQUEST REVIEW",
  PROJECT_CLOSED: "06. PROJECT CLOSED",
};

export function ClientPortal({
  user,
  token,
  briefs,
  onBriefCreated,
  onBriefUpdated,
  onBriefJoined,
  onNotify,
}: ClientPortalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(briefs[0]?.id ?? null);
  const [creatingNew, setCreatingNew] = useState(briefs.length === 0);

  // Dropbox input & PII mask state
  const [rawDraft, setRawDraft] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isUpdatingReply, setIsUpdatingReply] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [lastMaskInfo, setLastMaskInfo] = useState<{
    emails: number;
    phones: number;
  } | null>(null);

  // Join code
  const [accessCode, setAccessCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  // Quote highlight pin/hover
  const [hoverHighlight, setHoverHighlight] = useState<Omit<ActiveHighlight, "pinned"> | null>(
    null
  );
  const [pinnedHighlight, setPinnedHighlight] = useState<ActiveHighlight | null>(null);

  // Match freelancer form
  const [matchSkills, setMatchSkills] = useState<string[]>(["Web App", "Full-Stack"]);
  const [matchPlatform, setMatchPlatform] = useState("Responsive Web");
  const [matchBudget, setMatchBudget] = useState("$500 – $3,000");
  const [isMatching, setIsMatching] = useState(false);

  // Extra feature / Change Request form
  const [wantsExtraFeature, setWantsExtraFeature] = useState(false);
  const [changeRequestText, setChangeRequestText] = useState("");
  const [isWorkflowBusy, setIsWorkflowBusy] = useState(false);

  const activeBrief = useMemo(
    () => (creatingNew ? null : briefs.find((b) => b.id === selectedId) ?? briefs[0] ?? null),
    [briefs, selectedId, creatingNew]
  );

  const metrics = useMemo(() => calculateReadiness(activeBrief), [activeBrief]);
  const activeHighlight: ActiveHighlight | null =
    pinnedHighlight ?? (hoverHighlight ? { ...hoverHighlight, pinned: false } : null);

  const persistBriefPatch = async (next: SharedBriefRecord) => {
    onBriefUpdated(next);
    try {
      const synced = await updateSharedBrief(token, next.id, {
        title: next.title,
        replies: next.replies,
        brief: next,
      });
      onBriefUpdated(synced);
    } catch {
      // keep responsive local copy
    }
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("text/") && !file.name.endsWith(".txt") && !file.name.endsWith(".md")) {
      onNotify("Drop a plain text (.txt or .md) client message file.");
      return;
    }
    const content = await file.text();
    setRawDraft(content.slice(0, MAX_CHAR_LIMIT));
  };

  const handleAnalyzeNewRequest = async () => {
    const trimmed = rawDraft.trim();
    if (!trimmed) {
      onNotify("Paste your project request first.");
      return;
    }

    setIsAnalyzing(true);
    try {
      const pii = maskEmailsAndPhones(trimmed);
      setLastMaskInfo({ emails: pii.emailCount, phones: pii.phoneCount });

      const parsedBrief = analyzeBriefLocally(pii.maskedText);

      const inferredTitle =
        projectTitle.trim() ||
        trimmed.split(/\s+/).slice(0, 5).join(" ").slice(0, 48) ||
        "Client Request Brief";

      const created = await createSharedBrief(token, {
        title: inferredTitle,
        invitedClientEmails: [],
        replies: [],
        brief: parsedBrief,
        piiMaskedCount: pii.totalMasked,
      });

      onBriefCreated(created);
      setSelectedId(created.id);
      setCreatingNew(false);
      setRawDraft("");
      setProjectTitle("");
      onNotify(
        pii.totalMasked > 0
          ? `Masked ${pii.totalMasked} contact PII item(s) & drafted brief (${created.shareCode})`
          : `Brief audited & drafted (${created.shareCode})`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not create draft brief.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessCode.trim()) return;
    setIsJoining(true);
    try {
      const joined = await joinBriefWithCode(token, accessCode.trim());
      onBriefJoined(joined);
      setSelectedId(joined.id);
      setCreatingNew(false);
      setAccessCode("");
      onNotify(`Opened brief "${joined.title}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Brief code not found.");
    } finally {
      setIsJoining(false);
    }
  };

  const handleMatchFreelancer = async () => {
    if (!activeBrief) return;
    setIsMatching(true);
    try {
      const { brief: matched, matchNote } = await matchFreelancer(token, activeBrief.id, {
        skills: matchSkills.length > 0 ? matchSkills : ["Web App"],
        platform: matchPlatform,
        budgetTier: matchBudget,
      });
      onBriefUpdated(matched);
      onNotify(matchNote);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not match freelancer.");
    } finally {
      setIsMatching(false);
    }
  };

  const handleCloseProject = async () => {
    if (!activeBrief) return;
    setIsWorkflowBusy(true);
    try {
      const closed = await transitionBriefStage(token, activeBrief.id, "PROJECT_CLOSED");
      onBriefUpdated(closed);
      setWantsExtraFeature(false);
      onNotify("Project marked as closed. Thank you!");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not close project.");
    } finally {
      setIsWorkflowBusy(false);
    }
  };

  const handleSubmitExtraFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBrief || !changeRequestText.trim()) return;
    setIsWorkflowBusy(true);
    try {
      const updated = await submitChangeRequest(token, activeBrief.id, changeRequestText.trim());
      onBriefUpdated(updated);
      setChangeRequestText("");
      setWantsExtraFeature(false);
      onNotify("Change request sent to freelancer with original-brief diff.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not submit change request.");
    } finally {
      setIsWorkflowBusy(false);
    }
  };

  const handleCopyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(msg);
    } catch {
      onNotify("Clipboard unavailable — use Export Brief (.md).");
    }
  };

  const latestCr = activeBrief?.changeRequests?.[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      {/* Client Dashboard Header */}
      <section className="editorial-sheet p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="font-mono-tabular text-xs font-bold text-[var(--primary)] block">
            CLIENT DASHBOARD · {user.name.toUpperCase()}
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-1">
            Paste your request, clarify vague words, and match a freelancer.
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setCreatingNew(true)}
            className="editorial-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Vague Request</span>
          </motion.button>

          <form onSubmit={handleJoin} className="flex items-center gap-2">
            <div className="relative">
              <KeyRound
                className="w-3.5 h-3.5 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                placeholder="Open code (BR-...)"
                maxLength={20}
                className="pl-8 pr-3 py-2 text-xs font-mono-tabular bg-[var(--bg)] border border-[var(--border-hairline)] rounded-full focus:bg-[var(--surface)] focus:border-[var(--primary)] w-40"
              />
            </div>
            <button
              type="submit"
              disabled={isJoining || !accessCode.trim()}
              className="editorial-btn-ghost px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              {isJoining ? "..." : "Open"}
            </button>
          </form>
        </div>
      </section>

      {/* Existing Client Brief Selector Pills */}
      {briefs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {briefs.map((b) => {
            const active = !creatingNew && activeBrief?.id === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setCreatingNew(false);
                  setSelectedId(b.id);
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--ink)] text-[var(--bg)]"
                    : "bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                }`}
              >
                {b.title} · {STAGE_LABEL[b.stage]}
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 1 & 2: DROPBOX + PII MASKING + ANALYSE */}
      {(!activeBrief || creatingNew) ? (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDropFile}
          className={`editorial-surface p-6 sm:p-8 flex flex-col gap-5 transition-colors ${
            isDraggingFile
              ? "ring-2 ring-[var(--primary)] bg-[color-mix(in_srgb,var(--soft)_45%,var(--surface))]"
              : ""
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)] block">
                STEP 1 · VAGUE REQUEST DROPBOX &amp; PII MASKING
              </span>
              <h3 className="text-lg sm:text-xl font-extrabold text-[var(--ink-primary)] mt-1">
                Paste your message or drop a text file
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-xs font-mono-tabular font-bold">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Auto-masks emails &amp; phones before local analysis</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono-tabular text-[var(--ink-secondary)]">Quick examples:</span>
            {DEMO_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setRawDraft(p.text);
                  setProjectTitle(p.label);
                }}
                className="editorial-btn-ghost px-3 py-1 text-xs font-semibold cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder="Project name (optional, e.g. Startup Landing Page)"
            maxLength={100}
            className="w-full px-4 py-2.5 text-sm bg-[var(--bg)] border border-[var(--border-hairline)] rounded-xl focus:bg-[var(--surface)] focus:border-[var(--primary)]"
          />

          <div className="relative">
            <textarea
              rows={7}
              value={rawDraft}
              onChange={(e) => setRawDraft(e.target.value.slice(0, MAX_CHAR_LIMIT))}
              placeholder="Paste what you want built — e.g. 'Build a modern food ordering app for our cafe. Email me at founder@example.com or +91 9876543210...'"
              className="w-full p-4 text-sm leading-relaxed bg-[var(--bg)] border border-dashed border-[var(--border-hairline)] rounded-2xl focus:bg-[var(--surface)] focus:border-[var(--primary)] resize-y"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Drag &amp; drop a .txt note or type directly ({rawDraft.length}/{MAX_CHAR_LIMIT})</span>
              </span>
              {lastMaskInfo && (lastMaskInfo.emails > 0 || lastMaskInfo.phones > 0) && (
                <span className="text-[var(--status-confirmed-text)] font-bold">
                  Masked {lastMaskInfo.emails} email(s), {lastMaskInfo.phones} phone(s)
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <motion.button
              type="button"
              disabled={isAnalyzing || !rawDraft.trim()}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleAnalyzeNewRequest}
              className="editorial-btn-primary px-6 py-3 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Masking PII &amp; Auditing Quotes...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Mask Contacts &amp; Analyse Request</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </motion.button>
          </div>
        </motion.section>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeBrief.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-6"
          >
            {/* Stage Banner + PII Mask Summary */}
            <div className="editorial-sheet px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-3 py-1 rounded-full bg-[var(--ink)] text-[var(--bg)] font-mono-tabular text-[11px] font-bold">
                  {STAGE_LABEL[activeBrief.stage]}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)]">
                  CODE: {activeBrief.shareCode}
                </span>
                {activeBrief.piiMaskedCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-[11px] font-mono-tabular font-bold">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    <span>{activeBrief.piiMaskedCount} PII item(s) masked</span>
                  </span>
                )}
              </div>
              <div className="text-xs font-mono-tabular text-[var(--ink-secondary)]">
                Freelancer: <strong className="text-[var(--ink-primary)]">{activeBrief.freelancerName}</strong>
              </div>
            </div>

            {/* POST-DELIVERY FLOW: Work Delivered -> Extra Feature? -> Change Request / Project Closed */}
            {activeBrief.stage === "DELIVERED" && (
              <motion.section
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                className="editorial-surface p-6 bg-[var(--status-confirmed-bg)] border border-[var(--ok)] flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)] block">
                      WORK DELIVERED BY {activeBrief.freelancerName.toUpperCase()}
                    </span>
                    <h3 className="text-lg font-extrabold text-[var(--ink-primary)] mt-1">
                      Do you want any extra feature before closing the project?
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <motion.button
                      type="button"
                      disabled={isWorkflowBusy}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setWantsExtraFeature(true)}
                      className="editorial-btn-ghost px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      Yes — Add Change Request
                    </motion.button>
                    <motion.button
                      type="button"
                      disabled={isWorkflowBusy}
                      whileTap={{ scale: 0.97 }}
                      onClick={handleCloseProject}
                      className="editorial-btn-primary px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>No — Close Project</span>
                    </motion.button>
                  </div>
                </div>

                {wantsExtraFeature && (
                  <form onSubmit={handleSubmitExtraFeature} className="flex flex-col sm:flex-row gap-2.5 pt-2">
                    <input
                      type="text"
                      required
                      value={changeRequestText}
                      onChange={(e) => setChangeRequestText(e.target.value)}
                      placeholder="Describe the extra feature (will show diff vs original brief to freelancer)..."
                      className="flex-1 px-4 py-2.5 text-sm bg-[var(--surface)] border border-[var(--border-hairline)] rounded-full focus:border-[var(--primary)]"
                    />
                    <button
                      type="submit"
                      disabled={isWorkflowBusy || !changeRequestText.trim()}
                      className="editorial-btn-primary px-5 py-2.5 text-xs font-bold cursor-pointer"
                    >
                      Submit Change Request
                    </button>
                  </form>
                )}
              </motion.section>
            )}

            {activeBrief.stage === "CHANGE_REQUESTED" && latestCr && (
              <section className="editorial-surface p-6 bg-[var(--status-unclear-bg)] border border-[var(--warn)] flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-bold text-[var(--status-unclear-text)]">
                    <GitCompare className="w-4 h-4" aria-hidden="true" />
                    <span>
                      CHANGE REQUEST ({latestCr.status === "DISCUSS" ? "FREELANCER REQUESTED DISCUSSION" : "SENT TO FREELANCER"})
                    </span>
                  </span>
                </div>
                <p className="text-sm font-bold text-[var(--ink-primary)]">&ldquo;{latestCr.summary}&rdquo;</p>
                {latestCr.freelancerNote && (
                  <div className="p-3 rounded-xl bg-[var(--surface)] text-xs text-[var(--status-unclear-text)] flex items-start gap-2">
                    <MessageSquareWarning className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong>Freelancer note:</strong> {latestCr.freelancerNote}
                    </div>
                  </div>
                )}
                {latestCr.status === "DISCUSS" && (
                  <form onSubmit={handleSubmitExtraFeature} className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      required
                      value={changeRequestText}
                      onChange={(e) => setChangeRequestText(e.target.value)}
                      placeholder="Update your change request after discussion..."
                      className="flex-1 min-w-[220px] px-4 py-2 text-xs bg-[var(--surface)] border border-[var(--border-hairline)] rounded-full"
                    />
                    <button type="submit" className="editorial-btn-primary px-4 py-2 text-xs font-bold cursor-pointer">
                      Resubmit Change
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseProject}
                      className="editorial-btn-ghost px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      Close Project Instead
                    </button>
                  </form>
                )}
              </section>
            )}

            {activeBrief.stage === "PROJECT_CLOSED" && (
              <div className="px-5 py-4 rounded-2xl bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] flex items-center gap-2.5 text-sm font-bold">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Project Closed — All deliverables completed and signed off.</span>
              </div>
            )}

            {/* STEP 3 & 4: AI CHATBOT ASKS ABOUT VAGUE WORDS WITH OPTION CHIPS */}
            {activeBrief.stage === "DRAFT" && (
              <VagueChatbot
                brief={activeBrief}
                onAnswerUnclear={(id, clarification) => {
                  const next = {
                    ...activeBrief,
                    unclear: activeBrief.unclear.map((u) =>
                      u.id === id ? { ...u, clarification } : u
                    ),
                  };
                  persistBriefPatch(next);
                }}
                onAnswerMissing={(id, answer) => {
                  const next = {
                    ...activeBrief,
                    missing: activeBrief.missing.map((m) =>
                      m.id === id ? { ...m, answer, resolved: true } : m
                    ),
                  };
                  persistBriefPatch(next);
                }}
              />
            )}

            {/* STEP 6: READINESS SCORE + CONTRADICTION CHECK */}
            <ScopeRiskRadar
              brief={activeBrief}
              metrics={metrics}
              clientSignOff={activeBrief.clientSignOff}
            />
            <ContradictionPanel brief={activeBrief} readinessPercentage={metrics.percentage} />

            {/* STEP 5 & 7: DRAFT BRIEF (EDIT, COPY, EXPORT) */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,42%)_minmax(0,58%)] gap-6 items-start">
              <EvidencePane
                draftInput={activeBrief.original}
                onDraftChange={() => {}}
                originalText={activeBrief.original}
                replies={activeBrief.replies}
                activeHighlight={activeHighlight}
                onClearPin={() => setPinnedHighlight(null)}
                isAnalyzing={false}
                isUpdatingReply={isUpdatingReply}
                inputError={null}
                onAnalyze={() => {}}
                onSubmitReply={async (replyText) => {
                  setIsUpdatingReply(true);
                  const nextReplies = [...activeBrief.replies, replyText];
                  const evidenceText = [activeBrief.original, ...nextReplies].join("\n\n");
                  try {
                    const analyzed = analyzeBriefLocally(evidenceText);
                    const merged = mergeBriefWithReply(activeBrief, evidenceText, analyzed);
                    await persistBriefPatch({ ...activeBrief, ...merged, replies: nextReplies });
                    onNotify("Reply added & brief updated");
                  } catch {
                    await persistBriefPatch({ ...activeBrief, replies: nextReplies });
                    onNotify("Reply added to Evidence");
                  } finally {
                    setIsUpdatingReply(false);
                  }
                }}
              />

              <div className="flex flex-col gap-5">
                <WorkspaceCards
                  brief={activeBrief}
                  activeHighlight={activeHighlight}
                  onHighlightHover={setHoverHighlight}
                  onHighlightPin={(item) =>
                    setPinnedHighlight((prev) =>
                      prev && prev.sourceId === item.sourceId && prev.pinned
                        ? null
                        : { ...item, pinned: true }
                    )
                  }
                  onUpdateConfirmed={(id, requirement) =>
                    persistBriefPatch({
                      ...activeBrief,
                      confirmed: activeBrief.confirmed.map((c) =>
                        c.id === id ? { ...c, requirement } : c
                      ),
                    })
                  }
                  onDeleteConfirmed={(id) =>
                    persistBriefPatch({
                      ...activeBrief,
                      confirmed: activeBrief.confirmed.filter((c) => c.id !== id),
                    })
                  }
                  onUpdateUnclearClarification={(id, clarification) =>
                    persistBriefPatch({
                      ...activeBrief,
                      unclear: activeBrief.unclear.map((u) =>
                        u.id === id ? { ...u, clarification } : u
                      ),
                    })
                  }
                  onResolveMissing={(id, answer) =>
                    persistBriefPatch({
                      ...activeBrief,
                      missing: activeBrief.missing.map((m) =>
                        m.id === id ? { ...m, answer, resolved: true } : m
                      ),
                    })
                  }
                  onReopenMissing={(id) =>
                    persistBriefPatch({
                      ...activeBrief,
                      missing: activeBrief.missing.map((m) =>
                        m.id === id ? { ...m, resolved: false } : m
                      ),
                    })
                  }
                  onToggleDeliverableDone={(id) =>
                    persistBriefPatch({
                      ...activeBrief,
                      deliverables: activeBrief.deliverables.map((d) =>
                        d.id === id ? { ...d, done: !d.done } : d
                      ),
                    })
                  }
                  onUpdateDeliverableLabel={(id, label) =>
                    persistBriefPatch({
                      ...activeBrief,
                      deliverables: activeBrief.deliverables.map((d) =>
                        d.id === id ? { ...d, label } : d
                      ),
                    })
                  }
                  onToggleDeliverableStatus={(id) =>
                    persistBriefPatch({
                      ...activeBrief,
                      deliverables: activeBrief.deliverables.map((d) =>
                        d.id === id
                          ? {
                              ...d,
                              status:
                                d.status === "CONFIRMED" ? "TBC_CHECKPOINT" : "CONFIRMED",
                            }
                          : d
                      ),
                    })
                  }
                  onAddDeliverable={(label) =>
                    persistBriefPatch({
                      ...activeBrief,
                      deliverables: [
                        ...activeBrief.deliverables,
                        { id: createId("del"), label, status: "TBC_CHECKPOINT", done: false },
                      ],
                    })
                  }
                  onDeleteDeliverable={(id) =>
                    persistBriefPatch({
                      ...activeBrief,
                      deliverables: activeBrief.deliverables.filter((d) => d.id !== id),
                    })
                  }
                  onUpdateQuestion={(id, text) =>
                    persistBriefPatch({
                      ...activeBrief,
                      questions: activeBrief.questions.map((q) =>
                        q.id === id ? { ...q, text } : q
                      ),
                    })
                  }
                  onMoveQuestion={(index, direction) => {
                    const target = index + direction;
                    if (target < 0 || target >= activeBrief.questions.length) return;
                    const next = [...activeBrief.questions];
                    const [moved] = next.splice(index, 1);
                    next.splice(target, 0, moved);
                    persistBriefPatch({ ...activeBrief, questions: next });
                  }}
                  onDeleteQuestion={(id) =>
                    persistBriefPatch({
                      ...activeBrief,
                      questions: activeBrief.questions.filter((q) => q.id !== id),
                    })
                  }
                  onAddQuestion={(text) =>
                    persistBriefPatch({
                      ...activeBrief,
                      questions: [...activeBrief.questions, { id: createId("q"), text }],
                    })
                  }
                  onCopyQuestions={() =>
                    handleCopyText(
                      formatClientQuestions(activeBrief.questions),
                      "Questions copied"
                    )
                  }
                />

                {/* Copy / Export Brief Bar */}
                <section className="editorial-sheet px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono-tabular text-xs text-[var(--ink-secondary)]">
                    EDIT, COPY OR EXPORT BRIEF
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          formatFullBriefText(activeBrief, activeBrief.replies),
                          "Brief copied to clipboard"
                        )
                      }
                      className="editorial-btn-ghost px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Brief</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadMarkdownFile(
                          "briefready-scope.md",
                          formatBriefMarkdown(activeBrief, activeBrief.replies)
                        );
                        onNotify("Exported briefready-scope.md");
                      }}
                      className="editorial-btn-ghost px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Export (.md)</span>
                    </button>
                  </div>
                </section>
              </div>
            </div>

            {/* STEP 8: MATCH FREELANCER BY SKILLS, PLATFORM & BUDGET */}
            {activeBrief.stage === "DRAFT" && (
              <section className="editorial-surface p-6 sm:p-7 flex flex-col gap-5 bg-[color-mix(in_srgb,var(--soft)_30%,var(--surface))]">
                <div>
                  <span className="font-mono-tabular text-xs font-bold text-[var(--accent-cobalt)] block">
                    NEXT STEP · MATCH FREELANCER BY SKILLS, PLATFORM &amp; BUDGET
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[var(--ink-primary)] mt-1">
                    Assign your verified brief to a matching freelancer
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div>
                    <div className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] mb-2">
                      REQUIRED SKILLS
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SKILL_OPTIONS.map((skill) => {
                        const selected = matchSkills.includes(skill);
                        return (
                          <button
                            key={skill}
                            type="button"
                            onClick={() =>
                              setMatchSkills((prev) =>
                                prev.includes(skill)
                                  ? prev.filter((s) => s !== skill)
                                  : [...prev, skill]
                              )
                            }
                            className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              selected
                                ? "bg-[var(--primary)] text-[var(--on-primary)]"
                                : "bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink-secondary)]"
                            }`}
                          >
                            {skill}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] mb-2">
                      PLATFORM
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {PLATFORM_OPTIONS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setMatchPlatform(p)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold text-left cursor-pointer border transition-colors ${
                            matchPlatform === p
                              ? "bg-[var(--soft)] border-[var(--primary)] text-[var(--ink)]"
                              : "bg-[var(--surface)] border-[var(--border-soft)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] mb-2">
                      BUDGET RANGE
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {BUDGET_OPTIONS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setMatchBudget(b)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold text-left cursor-pointer border transition-colors ${
                            matchBudget === b
                              ? "bg-[var(--soft)] border-[var(--primary)] text-[var(--ink)]"
                              : "bg-[var(--surface)] border-[var(--border-soft)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-soft)]">
                  <span className="text-xs text-[var(--ink-secondary)] inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Freelancer receives locked evidence, verified quotes, and open questions.</span>
                  </span>
                  <motion.button
                    type="button"
                    disabled={isMatching}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={handleMatchFreelancer}
                    className="editorial-btn-primary px-6 py-3 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isMatching ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>Match &amp; Assign Freelancer</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                </div>
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
