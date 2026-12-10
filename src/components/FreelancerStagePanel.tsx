import { useState } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  GitCompare,
  Loader2,
  MessageSquare,
  PackageCheck,
  Play,
} from "lucide-react";
import type { SharedBriefRecord } from "../types/brief";

interface FreelancerStagePanelProps {
  record: SharedBriefRecord;
  busy: boolean;
  onAcceptAndStart: () => Promise<void>;
  onMarkDelivered: () => Promise<void>;
  onRespondChangeRequest: (
    crId: string,
    decision: "ACCEPTED" | "DISCUSS",
    note?: string
  ) => Promise<void>;
}

export function FreelancerStagePanel({
  record,
  busy,
  onAcceptAndStart,
  onMarkDelivered,
  onRespondChangeRequest,
}: FreelancerStagePanelProps) {
  const [discussOpen, setDiscussOpen] = useState(false);
  const [discussNote, setDiscussNote] = useState("");
  const latestCr = record.changeRequests?.[0] ?? null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      aria-label="Assigned Project Lifecycle"
      className="editorial-surface p-5 sm:p-6 flex flex-col gap-4 border-l-4 border-l-[var(--accent-cobalt)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono-tabular text-[11px] font-bold text-[var(--accent-cobalt)] block">
            ASSIGNED BRIEF WORKFLOW · {record.title.toUpperCase()}
          </span>
          <div className="text-sm font-extrabold text-[var(--ink-primary)] mt-0.5">
            {record.stage === "MATCHED" &&
              "Matched to you — review quotes & open questions below, then accept to start work."}
            {record.stage === "IN_PROGRESS" &&
              "In Progress — complete deliverables and mark work delivered when ready."}
            {record.stage === "DELIVERED" &&
              "Work Delivered — waiting for client review (close project or extra feature request)."}
            {record.stage === "CHANGE_REQUESTED" &&
              "Client requested a post-delivery change — review what changed vs. original brief."}
            {record.stage === "PROJECT_CLOSED" &&
              "Project Closed by client. All work completed."}
            {record.stage === "DRAFT" && "Draft brief saved."}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(record.stage === "MATCHED" || record.stage === "DRAFT") && (
            <motion.button
              type="button"
              disabled={busy}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={onAcceptAndStart}
              className="editorial-btn-primary px-5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Accept &amp; Start Work</span>
            </motion.button>
          )}

          {record.stage === "IN_PROGRESS" && (
            <motion.button
              type="button"
              disabled={busy}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={onMarkDelivered}
              className="editorial-btn-primary px-5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <PackageCheck className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Mark Work Delivered</span>
            </motion.button>
          )}

          {record.stage === "PROJECT_CLOSED" && (
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] text-xs font-mono-tabular font-bold">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>PROJECT CLOSED</span>
            </span>
          )}
        </div>
      </div>

      {/* Change Request Diff & Accept / No, Discuss Loop */}
      {record.stage === "CHANGE_REQUESTED" && latestCr && (
        <div className="p-4 rounded-2xl bg-[var(--status-unclear-bg)] border border-[var(--warn)] flex flex-col gap-3">
          <div className="flex items-center gap-2 font-mono-tabular text-xs font-bold text-[var(--status-unclear-text)]">
            <GitCompare className="w-4 h-4" aria-hidden="true" />
            <span>WHAT CHANGED VS. ORIGINAL BRIEF</span>
          </div>

          <ul className="flex flex-col gap-1.5 text-xs text-[var(--ink-primary)]">
            {latestCr.diffVsOriginal.map((line, i) => (
              <li key={i} className="font-mono-tabular">
                • {line}
              </li>
            ))}
          </ul>

          {latestCr.status === "DISCUSS" ? (
            <div className="text-xs font-semibold text-[var(--status-unclear-text)]">
              Sent back to client for discussion. Waiting for updated change request.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onRespondChangeRequest(latestCr.id, "ACCEPTED")}
                  className="editorial-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Accept Change &amp; Resume Work</span>
                </motion.button>
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setDiscussOpen((p) => !p)}
                  className="editorial-btn-ghost px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>No, Discuss</span>
                </motion.button>
              </div>

              {discussOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onRespondChangeRequest(latestCr.id, "DISCUSS", discussNote);
                    setDiscussOpen(false);
                    setDiscussNote("");
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={discussNote}
                    onChange={(e) => setDiscussNote(e.target.value)}
                    placeholder="Add timeline or pricing note for the client..."
                    className="flex-1 px-3.5 py-2 text-xs bg-[var(--surface)] border border-[var(--border-hairline)] rounded-full"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="editorial-btn-primary px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    Send Back to Client
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </motion.section>
  );
}
