import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  CloudUpload,
  FolderOpen,
  KeyRound,
  Loader2,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { AuthUser, Brief, FreelancerProfile, SharedBriefRecord } from "../types/brief";

interface FreelancerCloudBarProps {
  user: AuthUser | null;
  activeBrief: Brief | null;
  activeRecord: SharedBriefRecord | null;
  savedBriefs: SharedBriefRecord[];
  isSaving: boolean;
  onOpenAuth: (role: "freelancer" | "client") => void;
  onSaveCurrentBrief: (title: string, clientEmail: string) => Promise<void>;
  onSelectSavedBrief: (record: SharedBriefRecord) => void;
  onDeleteSavedBrief: (id: string) => Promise<void>;
  onCopyShareCode: (code: string) => void;
  onUpdateProfile: (profile: FreelancerProfile) => Promise<void>;
}

const ALL_SKILLS = [
  "Web App",
  "Mobile App",
  "Frontend",
  "Full-Stack",
  "UI Design",
  "Payments",
  "AI Integration",
];

const ALL_PLATFORMS = [
  "Responsive Web",
  "Mobile App (iOS + Android)",
  "Web + Admin Dashboard",
];

const ALL_BUDGETS = [
  "$500 – $1,500",
  "$500 – $3,000",
  "$3,000 – $8,000",
  "$8,000+",
];

export function FreelancerCloudBar({
  user,
  activeBrief,
  activeRecord,
  savedBriefs,
  isSaving,
  onOpenAuth,
  onSaveCurrentBrief,
  onSelectSavedBrief,
  onDeleteSavedBrief,
  onCopyShareCode,
  onUpdateProfile,
}: FreelancerCloudBarProps) {
  const [libraryOpen, setLibraryOpen] = useState(savedBriefs.length > 0 && !activeBrief);
  const [profileOpen, setProfileOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeRecord?.title ?? "");
  const [clientEmailDraft, setClientEmailDraft] = useState(
    activeRecord?.invitedClientEmails?.[0] ?? ""
  );

  const [skillsDraft, setSkillsDraft] = useState<string[]>(
    user?.profile?.skills ?? ["Web App", "Full-Stack"]
  );
  const [platformsDraft, setPlatformsDraft] = useState<string[]>(
    user?.profile?.platforms ?? ["Responsive Web"]
  );
  const [budgetDraft, setBudgetDraft] = useState<string>(
    user?.profile?.budgetTier ?? "$500 – $3,000"
  );

  const currentTitle = titleDraft || activeRecord?.title || "Untitled Client Scope";

  if (!user) {
    return (
      <div className="editorial-sheet px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[color-mix(in_srgb,var(--soft)_55%,var(--surface))] to-[var(--surface)]">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[var(--ink-primary)]">
          <KeyRound className="w-4 h-4 text-[var(--accent-cobalt)] shrink-0" aria-hidden="true" />
          <span>
            Sign in as a Freelancer to see assigned client briefs, or as a Client to draft &amp;
            match a brief.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onOpenAuth("freelancer")}
            className="editorial-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer"
          >
            Freelancer Login
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onOpenAuth("client")}
            className="editorial-btn-ghost px-4 py-1.5 text-xs font-bold cursor-pointer"
          >
            Client Portal
          </motion.button>
        </div>
      </div>
    );
  }

  return (
    <div className="editorial-sheet px-5 py-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLibraryOpen((p) => !p)}
            className="editorial-btn-ghost px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-cobalt)]" aria-hidden="true" />
            <span>Assigned &amp; Saved Briefs ({savedBriefs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen((p) => !p)}
            className="editorial-btn-ghost px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
            <span>Skills &amp; Match Profile</span>
          </button>

          {activeRecord && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onCopyShareCode(activeRecord.shareCode)}
              className="px-3.5 py-1.5 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-mono-tabular font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[var(--soft)]" aria-hidden="true" />
              <span>CODE: {activeRecord.shareCode}</span>
            </motion.button>
          )}
        </div>

        {activeBrief && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveCurrentBrief(currentTitle, clientEmailDraft.trim());
            }}
            className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end"
          >
            <input
              type="text"
              aria-label="Project brief title"
              value={titleDraft || activeRecord?.title || ""}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="Project title..."
              className="px-3 py-1.5 text-xs bg-[var(--bg)] border border-[var(--border-hairline)] rounded-full focus:bg-[var(--surface)] focus:border-[var(--primary)] w-40"
            />
            <input
              type="email"
              aria-label="Client email (optional)"
              value={clientEmailDraft}
              onChange={(e) => setClientEmailDraft(e.target.value)}
              placeholder="Client email..."
              className="px-3 py-1.5 text-xs bg-[var(--bg)] border border-[var(--border-hairline)] rounded-full focus:bg-[var(--surface)] focus:border-[var(--primary)] w-40"
            />
            <motion.button
              type="submit"
              disabled={isSaving}
              whileTap={{ scale: 0.97 }}
              className="editorial-btn-primary px-4 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{activeRecord ? "Sync Changes" : "Save Brief"}</span>
            </motion.button>
          </form>
        )}
      </div>

      {/* Freelancer Match Profile Drawer */}
      <AnimatePresence initial={false}>
        {profileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-[var(--border-soft)] pt-3 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-[11px] font-bold text-[var(--accent-cobalt)]">
                FREELANCER MATCHING PROFILE (SKILLS, PLATFORMS &amp; BUDGET)
              </span>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="p-1 text-[var(--ink-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {ALL_SKILLS.map((s) => {
                  const active = skillsDraft.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        setSkillsDraft((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))
                      }
                      className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                        active ? "bg-[var(--primary)] text-[var(--on-primary)]" : "bg-[var(--soft)] text-[var(--ink)]"
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_PLATFORMS.map((pl) => {
                  const active = platformsDraft.includes(pl);
                  return (
                    <button
                      key={pl}
                      type="button"
                      onClick={() =>
                        setPlatformsDraft((p) => (p.includes(pl) ? p.filter((x) => x !== pl) : [...p, pl]))
                      }
                      className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                        active ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--soft)] text-[var(--ink)]"
                      }`}
                    >
                      {pl}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {ALL_BUDGETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBudgetDraft(b)}
                    className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                      budgetDraft === b ? "bg-[var(--ok)] text-[var(--on-primary)]" : "bg-[var(--soft)] text-[var(--ink)]"
                    }`}
                  >
                    {b}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateProfile({
                      skills: skillsDraft,
                      platforms: platformsDraft,
                      budgetTier: budgetDraft,
                    });
                    setProfileOpen(false);
                  }}
                  className="editorial-btn-primary px-3.5 py-1 text-xs font-bold cursor-pointer ml-auto"
                >
                  Save Profile
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Assigned & Saved Briefs Drawer */}
      <AnimatePresence initial={false}>
        {libraryOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--border-soft)] pt-3"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)]">
                ASSIGNED &amp; SAVED CLIENT BRIEFS
              </span>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                aria-label="Close briefs list"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedBriefs.length === 0 ? (
              <p className="text-xs text-[var(--ink-secondary)] py-2">
                No briefs assigned yet. Clients matched to your skills appear here automatically.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {savedBriefs.map((item) => {
                  const isCurrent = activeRecord?.id === item.id;
                  const openTbc = item.missing.filter((m) => !m.resolved).length;
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                        isCurrent
                          ? "bg-[color-mix(in_srgb,var(--soft)_70%,var(--surface))] border-[var(--primary)]"
                          : "bg-[var(--bg)] border-[var(--border-soft)] hover:bg-[var(--surface)]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSavedBrief(item);
                          setTitleDraft(item.title);
                          setClientEmailDraft(item.invitedClientEmails[0] ?? "");
                          setLibraryOpen(false);
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-[var(--ink-primary)] truncate">
                          {item.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 font-mono-tabular text-[10px] text-[var(--ink-secondary)]">
                          <span className="font-bold text-[var(--accent-cobalt)]">
                            {item.shareCode}
                          </span>
                          <span>· {item.stage}</span>
                          <span>· {openTbc} TBC</span>
                          {item.clientSignOff && (
                            <span className="inline-flex items-center gap-0.5 text-[var(--status-confirmed-text)] font-bold">
                              <Check className="w-3 h-3" /> Signed
                            </span>
                          )}
                        </div>
                      </button>

                      {item.freelancerId === user.id && (
                        <button
                          type="button"
                          onClick={() => onDeleteSavedBrief(item.id)}
                          className="p-1.5 text-[var(--ink-secondary)] hover:text-[var(--status-missing-text)] cursor-pointer shrink-0"
                          aria-label={`Delete brief ${item.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
