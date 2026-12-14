import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileEdit,
  Link2,
  Loader2,
  MessageSquare,
  Play,
  Send,
  XCircle,
} from "lucide-react";
import {
  buildShareUrl,
  createCloudChangeRequest,
  respondToCloudChangeRequest,
  sendCloudBriefMessage,
  subscribeToBriefLiveStreams,
  updateCloudBriefStage,
  type CloudBriefMessage,
  type CloudBriefStage,
  type CloudChangeRequest,
  type CloudSharedBrief,
  type CloudStageEvent,
} from "../lib/cloudBriefSync";
import { useI18n } from "../lib/i18n";

interface LiveCollaborationPanelProps {
  cloudBrief: CloudSharedBrief;
  role: "client" | "freelancer";
  user: User;
  onNotify?: (msg: string) => void;
}

const STAGE_STEPS: Array<{
  stage: CloudBriefStage;
  labelKey:
    | "live.stageSent"
    | "live.stageViewed"
    | "live.stageAccepted"
    | "live.stageInProgress"
    | "live.stageDelivered";
}> = [
  { stage: "SENT", labelKey: "live.stageSent" },
  { stage: "VIEWED", labelKey: "live.stageViewed" },
  { stage: "ACCEPTED", labelKey: "live.stageAccepted" },
  { stage: "IN_PROGRESS", labelKey: "live.stageInProgress" },
  { stage: "DELIVERED", labelKey: "live.stageDelivered" },
];

const STAGE_ORDER: Record<CloudBriefStage, number> = {
  SENT: 0,
  VIEWED: 1,
  CHANGE_REQUESTED: 1,
  ACCEPTED: 2,
  IN_PROGRESS: 3,
  DELIVERED: 4,
  DECLINED: -1,
};

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function LiveCollaborationPanel({
  cloudBrief,
  role,
  user,
  onNotify,
}: LiveCollaborationPanelProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<CloudBriefMessage[]>([]);
  const [changeRequests, setChangeRequests] = useState<CloudChangeRequest[]>([]);
  const [stageEvents, setStageEvents] = useState<CloudStageEvent[]>([]);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [messageDraft, setMessageDraft] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);

  const [crFormOpen, setCrFormOpen] = useState(false);
  const [crSummary, setCrSummary] = useState("");
  const [crImpact, setCrImpact] = useState("");
  const [submittingCr, setSubmittingCr] = useState(false);

  const [crReplyMap, setCrReplyMap] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const shareUrl = buildShareUrl(cloudBrief.shareCode);
  const isTerminal =
    cloudBrief.stage === "DELIVERED" || cloudBrief.stage === "DECLINED";
  const currentRank = STAGE_ORDER[cloudBrief.stage] ?? 0;

  useEffect(() => {
    const unsubscribe = subscribeToBriefLiveStreams(cloudBrief.shareCode, {
      onMessages: setMessages,
      onChangeRequests: setChangeRequests,
      onStageEvents: setStageEvents,
      onError: (err) => setActionError(err.message),
    });
    return unsubscribe;
  }, [cloudBrief.shareCode]);

  const handleCopy = async (text: string, which: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "code") {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      }
      onNotify?.(
        which === "code" ? t("live.copiedCode") : t("live.copiedLink")
      );
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = messageDraft.trim();
    if (!clean || sendingMessage) return;
    setSendingMessage(true);
    setActionError(null);
    try {
      await sendCloudBriefMessage({
        shareCode: cloudBrief.shareCode,
        user,
        role,
        text: clean,
      });
      setMessageDraft("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSummary = crSummary.trim();
    if (!cleanSummary || submittingCr) return;
    setSubmittingCr(true);
    setActionError(null);
    try {
      await createCloudChangeRequest({
        shareCode: cloudBrief.shareCode,
        user,
        summary: cleanSummary,
        proposedImpact: crImpact.trim(),
      });
      setCrSummary("");
      setCrImpact("");
      setCrFormOpen(false);
      onNotify?.(t("live.crSubmittedToast"));
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not submit change request."
      );
    } finally {
      setSubmittingCr(false);
    }
  };

  const handleRespondCr = async (
    crId: string,
    decision: "ACCEPTED" | "DISCUSS"
  ) => {
    setBusyAction(`cr-${crId}`);
    setActionError(null);
    try {
      await respondToCloudChangeRequest({
        shareCode: cloudBrief.shareCode,
        changeRequestId: crId,
        decision,
        clientResponse: crReplyMap[crId] ?? "",
        user,
      });
      setCrReplyMap((prev) => ({ ...prev, [crId]: "" }));
      onNotify?.(
        decision === "ACCEPTED"
          ? t("live.crApprovedToast")
          : t("live.crDiscussToast")
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update change request."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStageChange = async (
    stage: CloudBriefStage,
    deliveryStatus: CloudSharedBrief["deliveryStatus"],
    note: string
  ) => {
    setBusyAction(`stage-${stage}`);
    setActionError(null);
    try {
      await updateCloudBriefStage({
        shareCode: cloudBrief.shareCode,
        stage,
        deliveryStatus,
        user,
        role,
        note,
      });
      onNotify?.(`${t("live.stageUpdatedToast")} ${deliveryStatus}`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update stage."
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Cross-Device Share Link & Access Code Strip */}
      <div className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] uppercase tracking-wide">
              {t("live.crossDeviceEyebrow")}
            </p>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {t("live.crossDeviceDesc")}
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-extrabold px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)]">
            {cloudBrief.shareCode}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-soft)] font-mono-tabular text-xs text-[var(--ink)] truncate">
            {shareUrl}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy(shareUrl, "link")}
              className="editorial-btn-primary px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {copiedLink ? t("live.copiedLink") : t("live.copyLink")}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopy(cloudBrief.shareCode, "code")}
              className="editorial-btn-ghost bg-[var(--surface)] px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {copiedCode ? (
                <Check
                  className="w-3.5 h-3.5 text-[var(--status-confirmed-text)] shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {copiedCode ? t("live.copiedCode") : t("live.copyCode")}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Live Stage Progression Across Devices */}
      <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-mono-tabular text-xs font-bold text-[var(--primary)] uppercase">
            {t("live.stageHeading")}
          </h4>
          <span
            className={`font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-full ${
              cloudBrief.stage === "DELIVERED" ||
              cloudBrief.stage === "ACCEPTED" ||
              cloudBrief.stage === "IN_PROGRESS"
                ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                : cloudBrief.stage === "CHANGE_REQUESTED"
                ? "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)]"
                : cloudBrief.stage === "DECLINED"
                ? "bg-[var(--status-missing-bg)] text-[var(--status-missing-text)]"
                : "bg-[var(--soft)] text-[var(--ink)]"
            }`}
          >
            {cloudBrief.deliveryStatus}
          </span>
        </div>

        <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STAGE_STEPS.map((step, idx) => {
            const reached =
              cloudBrief.stage !== "DECLINED" && currentRank >= idx;
            const isCurrent = cloudBrief.stage === step.stage;
            return (
              <li
                key={step.stage}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  isCurrent
                    ? "bg-[var(--status-confirmed-bg)] border-[var(--primary)] text-[var(--primary)]"
                    : reached
                    ? "bg-[var(--bg)] border-[var(--status-confirmed-border)] text-[var(--status-confirmed-text)]"
                    : "bg-[var(--bg)]/60 border-[var(--border-soft)] text-[var(--ink-secondary)]"
                }`}
              >
                {reached ? (
                  <CheckCircle2
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className="w-3.5 h-3.5 shrink-0 opacity-60"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{t(step.labelKey)}</span>
              </li>
            );
          })}
        </ol>

        {/* Freelancer Real-Time Stage Controls */}
        {role === "freelancer" && !isTerminal && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-soft)]">
            {cloudBrief.stage !== "ACCEPTED" &&
              cloudBrief.stage !== "IN_PROGRESS" && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void handleStageChange(
                      "ACCEPTED",
                      "Accepted",
                      "Freelancer accepted the finalized brief scope"
                    )
                  }
                  className="editorial-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t("fl.acceptBrief")}</span>
                </button>
              )}

            {(cloudBrief.stage === "ACCEPTED" ||
              cloudBrief.stage === "VIEWED" ||
              cloudBrief.stage === "CHANGE_REQUESTED") && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void handleStageChange(
                    "IN_PROGRESS",
                    "Accepted",
                    "Work started — project is now In Progress"
                  )
                }
                className="editorial-btn-ghost px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>{t("live.markInProgress")}</span>
              </button>
            )}

            {(cloudBrief.stage === "ACCEPTED" ||
              cloudBrief.stage === "IN_PROGRESS") && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void handleStageChange(
                    "DELIVERED",
                    "Completed",
                    "Freelancer marked project deliverables as Delivered"
                  )
                }
                className="editorial-btn-ghost px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 text-[var(--status-confirmed-text)] shrink-0" aria-hidden="true" />
                <span>{t("live.markDelivered")}</span>
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setCrFormOpen((prev) => !prev)}
              className="editorial-btn-ghost px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileEdit className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
              <span>{t("live.requestChanges")}</span>
            </button>

            {cloudBrief.stage !== "IN_PROGRESS" && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void handleStageChange(
                    "DECLINED",
                    "Declined",
                    "Freelancer declined the brief"
                  )
                }
                className="px-3.5 py-2 rounded-full border border-[var(--status-missing-border)] text-[var(--status-missing-text)] hover:bg-[var(--status-missing-bg)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t("fl.decline")}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-xl bg-[var(--status-missing-bg)] border border-[var(--status-missing-border)] text-xs font-semibold text-[var(--status-missing-text)]"
        >
          {actionError}
        </div>
      )}

      {/* 3. Change Request Composer (Freelancer) + Live Change Requests List */}
      {(crFormOpen || changeRequests.length > 0) && (
        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-mono-tabular text-xs font-bold text-[var(--status-unclear-text)] uppercase flex items-center gap-1.5">
              <FileEdit className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t("live.changeRequestsHeading")} ({changeRequests.length})
              </span>
            </h4>
          </div>

          {crFormOpen && role === "freelancer" && !isTerminal && (
            <form
              onSubmit={handleSubmitChangeRequest}
              className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] flex flex-col gap-2.5"
            >
              <label
                htmlFor="cr-summary-input"
                className="text-xs font-bold text-[var(--ink)]"
              >
                {t("live.crSummaryLabel")}
              </label>
              <textarea
                id="cr-summary-input"
                rows={2}
                maxLength={600}
                value={crSummary}
                onChange={(e) => setCrSummary(e.target.value)}
                placeholder={t("live.crSummaryPlaceholder")}
                className="w-full p-2.5 text-xs sm:text-sm rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
              />
              <input
                type="text"
                maxLength={300}
                value={crImpact}
                onChange={(e) => setCrImpact(e.target.value)}
                placeholder={t("live.crImpactPlaceholder")}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCrFormOpen(false)}
                  className="editorial-btn-ghost px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  {t("confirm.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submittingCr || !crSummary.trim()}
                  className="editorial-btn-primary px-4 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {submittingCr ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{t("live.submitCr")}</span>
                </button>
              </div>
            </form>
          )}

          {changeRequests.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {changeRequests.map((cr) => (
                <li
                  key={cr.id}
                  className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      {cr.authorName} ·{" "}
                      <span className="font-mono-tabular font-normal text-[var(--ink-secondary)]">
                        {formatTimeShort(cr.createdAt)}
                      </span>
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        cr.status === "ACCEPTED"
                          ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                          : cr.status === "DISCUSS"
                          ? "bg-[var(--soft)] text-[var(--ink)]"
                          : "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)]"
                      }`}
                    >
                      {cr.status}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-[var(--ink)]">
                    {cr.summary}
                  </p>
                  {cr.proposedImpact && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {t("live.impactPrefix")} {cr.proposedImpact}
                    </p>
                  )}
                  {cr.clientResponse && (
                    <p className="text-xs px-3 py-1.5 rounded-lg bg-[var(--status-confirmed-bg)]/60 text-[var(--status-confirmed-text)] font-medium">
                      {t("live.clientNotePrefix")} {cr.clientResponse}
                    </p>
                  )}

                  {role === "client" && cr.status !== "ACCEPTED" && !isTerminal && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                      <input
                        type="text"
                        maxLength={600}
                        value={crReplyMap[cr.id] ?? ""}
                        onChange={(e) =>
                          setCrReplyMap((prev) => ({
                            ...prev,
                            [cr.id]: e.target.value,
                          }))
                        }
                        placeholder={t("live.crClientReplyPlaceholder")}
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRespondCr(cr.id, "ACCEPTED")}
                          className="editorial-btn-primary px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          {t("live.approveCr")}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRespondCr(cr.id, "DISCUSS")}
                          className="editorial-btn-ghost bg-[var(--surface)] px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          {t("live.discussCr")}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 4. Live Follow-Up Questions & Replies Thread */}
      <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-mono-tabular text-xs font-bold text-[var(--primary)] uppercase flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t("live.messagesHeading")} ({messages.length})
            </span>
          </h4>
        </div>

        {messages.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">
            {t("live.messagesEmpty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
            {messages.map((m) => {
              const isMine = m.authorRole === role;
              return (
                <li
                  key={m.id}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex flex-col gap-1 ${
                    isMine
                      ? "bg-[var(--status-confirmed-bg)]/55 border-[var(--status-confirmed-border)]/50"
                      : "bg-[var(--bg)] border-[var(--border-soft)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[var(--primary)]">
                      {m.authorName} ·{" "}
                      {m.authorRole === "client"
                        ? t("nav.client")
                        : t("nav.freelancer")}
                    </span>
                    <span className="font-mono-tabular text-[var(--ink-secondary)]">
                      {formatTimeShort(m.createdAt)}
                    </span>
                  </div>
                  <p className="text-[var(--ink)] leading-relaxed break-words">
                    {m.text}
                  </p>
                </li>
              );
            })}
          </ul>
        )}

        <form
          onSubmit={handleSendMessage}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
        >
          <input
            type="text"
            maxLength={1000}
            value={messageDraft}
            onChange={(e) => setMessageDraft(e.target.value)}
            placeholder={
              role === "freelancer"
                ? t("live.msgPlaceholderFreelancer")
                : t("live.msgPlaceholderClient")
            }
            className="flex-1 px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-[var(--bg)] border border-[var(--line)] text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:border-[var(--primary)]"
          />
          <button
            type="submit"
            disabled={sendingMessage || !messageDraft.trim()}
            className="editorial-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sendingMessage ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{t("live.sendMsg")}</span>
          </button>
        </form>
      </div>

      {/* 5. Compact Real-Time Stage Activity Timeline */}
      {stageEvents.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--border-soft)] flex flex-col gap-2">
          <h4 className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] uppercase">
            {t("live.timelineHeading")}
          </h4>
          <ol className="flex flex-col gap-1.5">
            {stageEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
              >
                <span className="text-[var(--ink)]">
                  <strong className="font-mono-tabular text-[var(--primary)]">
                    {ev.stage.replace(/_/g, " ")}
                  </strong>{" "}
                  — {ev.note || ev.actorName}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--ink-secondary)] shrink-0">
                  {formatTimeShort(ev.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
