import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent } from "react";
import type { User } from "firebase/auth";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  Globe,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
  UserCheck,
  Wallet,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import type { ClientRequestHistoryItem } from "../lib/clientHistory";
import type { CloudSharedBrief } from "../lib/cloudBriefSync";
import {
  ClientRequestHistoryPanel,
  PostSendHistoryModal,
} from "./ClientRequestHistory";
import { LiveCollaborationPanel } from "./LiveCollaborationPanel";
import {
  detectBriefTypes,
  formatBriefConfirmationCopy,
  rankDemoFreelancersForBrief,
  type DemoFreelancer,
  type LocalSentBrief,
} from "../lib/demoFreelancers";
import {
  ACCEPTED_DOCUMENT_TYPES,
  SUPPORTED_FORMATS_LABEL,
  extractTextFromFile,
  extractTextFromHtml,
  mergeImportedText,
  normalizeExtractedText,
} from "../lib/documentParser";
import { useI18n } from "../lib/i18n";
import {
  detectLiveGibberishWords,
  validateCustomAnswer,
} from "../lib/inputValidation";
import { inferOptionChipsForMissing, inferOptionChipsForUnclear } from "../lib/optionChips";
import { DEMO_PRESETS, type DemoPreset } from "../lib/presets";
import { exportBrandedBriefPdf } from "../lib/pdfBriefExport";
import { findQuoteRange } from "../lib/quoteVerify";
import { calculateReadiness } from "../lib/readiness";
import {
  appendRefinementToDraft,
  getProgressiveSuggestions,
} from "../lib/statementSuggester";
import type { Brief } from "../types/brief";

export const CLIENT_MAX_CHAR_LIMIT = 5000;
const MAX_GUIDED_QUESTIONS = 7;

type FlowStage = "review" | "questions" | "ready";

interface GuidedQuestion {
  id: string;
  kind: "unclear" | "missing";
  quote: string | null;
  topic: string;
  question: string;
  helper: string;
  options: string[];
  answer: string;
  confirmed: boolean;
  importance: number;
}

interface HighlightSpan {
  start: number;
  end: number;
  kind: "confirmed" | "unclear";
  sourceId: string;
  resolved: boolean;
}

function scoreImportance(text: string, kind: "unclear" | "missing"): number {
  const lower = text.toLowerCase();
  if (/\b(budget|payment|price|cost|pay|deposit|fee|invoice)\b/.test(lower)) return 100;
  if (/\b(deadline|timeline|quickly|asap|urgent|launch|date|week|month|immediately|schedule)\b/.test(lower)) {
    return 92;
  }
  if (/\b(ai|feature|core|role|workflow|scope|clone|like |app|functionality)\b/.test(lower)) {
    return 84;
  }
  if (/\b(platform|device|ios|android|web|mobile|responsive)\b/.test(lower)) return 76;
  if (/\b(page|screen|view|count|section)\b/.test(lower)) return 68;
  if (/\b(modern|premium|clean|sleek|style|design|look|aesthetic|simple)\b/.test(lower)) return 62;
  if (/\b(content|asset|copy|logo|image|brand)\b/.test(lower)) return 52;
  if (/\b(acceptance|sign-off|done|testing|qa|revision)\b/.test(lower)) return 44;
  return kind === "unclear" ? 58 : 40;
}

function buildClientQuestionForUnclear(quote: string, reason: string): string {
  const combined = `${quote} ${reason}`.toLowerCase();
  if (/\b(quickly|asap|urgent|fast|soon|immediately|next week)\b/.test(combined)) {
    return `You mentioned "${quote}" — what target launch timeline are you aiming for?`;
  }
  if (/\b(modern|premium|clean|sleek|cool|simple|good|best)\b/.test(combined)) {
    return `What does "${quote}" look like to you?`;
  }
  if (/\b(ai|smart|auto|bot)\b/.test(combined)) {
    return `Which specific "${quote}" capability do you want in version 1?`;
  }
  if (/\b(budget|pay|price|cost)\b/.test(combined)) {
    return `For "${quote}", what budget range and payment split works best for you?`;
  }
  if (/\b(app|platform|website|site)\b/.test(combined)) {
    return `For "${quote}", which devices or platforms should it work on first?`;
  }
  return `What specifically do you mean by "${quote}"?`;
}

function ensureThreeToFourOptions(primary: string[] | undefined, fallback: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const defaultExtras = [
    "Keep version 1 simple & focused",
    "Include full polished experience",
    "Let freelancer recommend best option",
  ];

  for (const item of [...(primary ?? []), ...fallback, ...defaultExtras]) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length === 4) break;
  }

  return out.slice(0, 4);
}

function buildGuidedQuestions(brief: Brief): GuidedQuestion[] {
  const items: GuidedQuestion[] = [];

  for (const u of brief.unclear) {
    const fallback = inferOptionChipsForUnclear(u.quote, u.reason);
    items.push({
      id: u.id,
      kind: "unclear",
      quote: u.quote,
      topic: `Clarify "${u.quote}"`,
      question:
        u.question && u.question.trim().length > 0
          ? u.question
          : buildClientQuestionForUnclear(u.quote, u.reason),
      helper: u.reason,
      options: ensureThreeToFourOptions(u.optionChips, fallback),
      answer: u.clarification,
      confirmed: u.clarification.trim().length > 0,
      importance:
        typeof u.importance === "number"
          ? u.importance
          : scoreImportance(`${u.quote} ${u.reason}`, "unclear"),
    });
  }

  for (const m of brief.missing) {
    const fallback = inferOptionChipsForMissing(m.category);
    items.push({
      id: m.id,
      kind: "missing",
      quote: null,
      topic: m.category,
      question: m.prompt,
      helper: "Missing from your initial note — a quick answer helps avoid surprises later.",
      options: ensureThreeToFourOptions(m.optionChips, fallback),
      answer: m.answer,
      confirmed: m.resolved && m.answer.trim().length > 0,
      importance:
        typeof m.importance === "number"
          ? m.importance
          : scoreImportance(`${m.category} ${m.prompt}`, "missing"),
    });
  }

  return items
    .sort((a, b) => b.importance - a.importance)
    .slice(0, MAX_GUIDED_QUESTIONS);
}

function getValidSpans(
  text: string,
  item: { quote: string; start?: number; end?: number; occurrences?: Array<{ start: number; end: number }> }
): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = [];

  if (Array.isArray(item.occurrences) && item.occurrences.length > 0) {
    for (const occ of item.occurrences) {
      if (occ.start >= 0 && occ.end <= text.length && occ.end > occ.start) {
        spans.push({ start: occ.start, end: occ.end });
      }
    }
    if (spans.length > 0) return spans;
  }

  if (
    typeof item.start === "number" &&
    typeof item.end === "number" &&
    item.start >= 0 &&
    item.end <= text.length &&
    item.end > item.start
  ) {
    return [{ start: item.start, end: item.end }];
  }

  if (item.quote) {
    const range = findQuoteRange(text, item.quote);
    if (range) return [range];
  }
  return [];
}

function buildAllHighlightSpans(text: string, brief: Brief): HighlightSpan[] {
  const candidates: HighlightSpan[] = [];

  for (const item of brief.unclear) {
    const ranges = getValidSpans(text, item);
    for (const range of ranges) {
      candidates.push({
        start: range.start,
        end: range.end,
        kind: "unclear",
        sourceId: item.id,
        resolved: item.clarification.trim().length > 0,
      });
    }
  }

  for (const item of brief.confirmed) {
    const ranges = getValidSpans(text, item);
    for (const range of ranges) {
      candidates.push({
        start: range.start,
        end: range.end,
        kind: "confirmed",
        sourceId: item.id,
        resolved: true,
      });
    }
  }

  candidates.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: HighlightSpan[] = [];
  let cursor = 0;
  for (const span of candidates) {
    if (span.start >= cursor) {
      nonOverlapping.push(span);
      cursor = span.end;
    }
  }
  return nonOverlapping;
}

function HighlightedClientMessage({
  text,
  brief,
  activeQuestionId,
  onSelectUnclear,
}: {
  text: string;
  brief: Brief;
  activeQuestionId: string | null;
  onSelectUnclear?: (id: string) => void;
}) {
  const spans = useMemo(() => buildAllHighlightSpans(text, brief), [text, brief]);

  if (spans.length === 0) {
    return <span className="whitespace-pre-wrap break-words">{text}</span>;
  }

  const parts: Array<{ key: string; content: string; span?: HighlightSpan }> = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      parts.push({ key: `t-${cursor}`, content: text.slice(cursor, span.start) });
    }
    parts.push({
      key: `h-${span.kind}-${span.sourceId}-${span.start}`,
      content: text.slice(span.start, span.end),
      span,
    });
    cursor = span.end;
  }

  if (cursor < text.length) {
    parts.push({ key: `t-${cursor}`, content: text.slice(cursor) });
  }

  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part) => {
        if (!part.span) return <span key={part.key}>{part.content}</span>;
        const isActive = activeQuestionId === part.span.sourceId;
        const isGreen = part.span.kind === "confirmed" || part.span.resolved;
        const isClickable = part.span.kind === "unclear" && Boolean(onSelectUnclear);

        const colorClasses = isGreen
          ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-b-2 border-[var(--status-confirmed-border)]"
          : "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] border-b-2 border-[var(--status-unclear-border)]";

        const activeClasses = isActive
          ? "ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)] font-extrabold px-1.5 py-0.5 rounded-md shadow-xs"
          : "px-1 py-0.5 rounded-sm font-semibold";

        if (isClickable) {
          return (
            <button
              key={part.key}
              type="button"
              onClick={() => onSelectUnclear?.(part.span!.sourceId)}
              aria-current={isActive ? "true" : undefined}
              title={
                part.span.resolved
                  ? "Client confirmed — click to edit"
                  : "Vague phrase — click to clarify"
              }
              className={`${colorClasses} ${activeClasses} inline-flex items-baseline gap-1 transition-all duration-200 cursor-pointer align-baseline`}
            >
              <span>{part.content}</span>
              {isGreen && (
                <Check
                  className="w-3.5 h-3.5 shrink-0 inline self-center text-[var(--status-confirmed-text)]"
                  aria-label="Confirmed"
                />
              )}
            </button>
          );
        }

        return (
          <mark
            key={part.key}
            aria-current={isActive ? "true" : undefined}
            className={`${colorClasses} ${activeClasses} inline-flex items-baseline gap-1 transition-all duration-200`}
          >
            <span>{part.content}</span>
            {isGreen && (
              <Check
                className="w-3.5 h-3.5 shrink-0 inline self-center text-[var(--status-confirmed-text)]"
                aria-label="Confirmed"
              />
            )}
          </mark>
        );
      })}
    </span>
  );
}

interface ClientGuidedFlowProps {
  draftInput: string;
  onDraftChange: (val: string) => void;
  brief: Brief | null;
  isAnalyzing: boolean;
  isSending: boolean;
  sentRecord: LocalSentBrief | null;
  inputError: string | null;
  manualBanner: string | null;
  onAnalyze: () => void;
  onSelectPreset: (preset: DemoPreset) => void;
  onRequestReset: () => void;
  onAnswerUnclear: (id: string, answer: string) => void;
  onAnswerMissing: (id: string, answer: string) => void;
  onSendToFreelancer: (freelancer: DemoFreelancer) => Promise<void>;
  firebaseUser?: User | null;
  activeCloudBrief?: CloudSharedBrief | null;
  clientCloudBriefs?: CloudSharedBrief[];
  isPublishingLive?: boolean;
  onPublishLiveBrief?: (preferredFreelancerName?: string) => Promise<void>;
  onSelectClientCloudBrief?: (cloudBrief: CloudSharedBrief) => void;
  onSignInGoogle?: () => Promise<User | null>;
  onSignOutGoogle?: () => Promise<void>;
  onNotify?: (msg: string) => void;
  clientHistory?: ClientRequestHistoryItem[];
  postSendPromptItemId?: string | null;
  onDismissPostSendPrompt?: () => void;
  onGoHome?: () => void;
  onOpenFreelancerInbox?: () => void;
  onSelectHistoryItem?: (item: ClientRequestHistoryItem) => void;
  onStartNewRequest?: () => void;
}

export function ClientGuidedFlow({
  draftInput,
  onDraftChange,
  brief,
  isAnalyzing,
  isSending,
  sentRecord,
  inputError,
  manualBanner,
  onAnalyze,
  onSelectPreset,
  onRequestReset,
  onAnswerUnclear,
  onAnswerMissing,
  onSendToFreelancer,
  firebaseUser = null,
  activeCloudBrief = null,
  clientCloudBriefs = [],
  isPublishingLive = false,
  onPublishLiveBrief,
  onSelectClientCloudBrief,
  onSignInGoogle,
  onSignOutGoogle,
  onNotify,
  clientHistory = [],
  postSendPromptItemId = null,
  onDismissPostSendPrompt,
  onGoHome,
  onOpenFreelancerInbox,
  onSelectHistoryItem,
  onStartNewRequest,
}: ClientGuidedFlowProps) {
  const { t, translatePhrase } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const ghostOverlayRef = useRef<HTMLDivElement | null>(null);
  const pasteBoxRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const progressive = useMemo(
    () => getProgressiveSuggestions(draftInput),
    [draftInput]
  );
  const questions = useMemo(() => (brief ? buildGuidedQuestions(brief) : []), [brief]);
  const readiness = useMemo(() => calculateReadiness(brief), [brief]);
  const rankedFreelancers = useMemo(
    () => (brief ? rankDemoFreelancersForBrief(brief) : []),
    [brief]
  );
  const detectedBriefTypes = useMemo(() => (brief ? detectBriefTypes(brief) : []), [brief]);

  const [flowStage, setFlowStage] = useState<FlowStage>(() =>
    sentRecord || activeCloudBrief ? "ready" : "review"
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [customAnswer, setCustomAnswer] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const [selectedFreelancerId, setSelectedFreelancerId] = useState<string | null>(
    () => sentRecord?.freelancerId ?? null
  );
  const [showSentBrief, setShowSentBrief] = useState(false);
  const [copiedSentBrief, setCopiedSentBrief] = useState(false);
  const [pdfExported, setPdfExported] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isReadingImport, setIsReadingImport] = useState(false);
  const [isCaretAtEnd, setIsCaretAtEnd] = useState(true);
  const [dismissedGhostInput, setDismissedGhostInput] = useState<string | null>(null);
  const [starterIndex, setStarterIndex] = useState(0);
  const [importedSources, setImportedSources] = useState<
    Array<{ id: string; label: string; charCount: number }>
  >([]);
  const [pasteNotice, setPasteNotice] = useState<{
    tone: "success" | "warn" | "error";
    text: string;
  } | null>(null);

  // Clear attached source badges if the draft message is wiped
  useEffect(() => {
    if (!draftInput.trim() && importedSources.length > 0) {
      setImportedSources([]);
    }
  }, [draftInput, importedSources.length]);

  // Jump back to the #1 matching statement whenever the top suggestion updates
  const topSuggestionId = progressive.suggestions[0]?.id ?? "";
  useEffect(() => {
    setStarterIndex(0);
  }, [topSuggestionId]);

  // Reset to highlight overview whenever a brand-new brief is generated (unless already sent or live-shared)
  useEffect(() => {
    setFlowStage(sentRecord || activeCloudBrief ? "ready" : "review");
    setCurrentIndex(0);
    setSkippedIds([]);
    setCustomAnswer("");
    setCustomError(null);
    setSelectedFreelancerId(sentRecord?.freelancerId ?? null);
    setShowSentBrief(false);
  }, [brief?.original]);

  useEffect(() => {
    if (activeCloudBrief) {
      setFlowStage("ready");
    }
  }, [activeCloudBrief?.shareCode]);

  useEffect(() => {
    if (sentRecord) {
      setSelectedFreelancerId(sentRecord.freelancerId);
    }
  }, [sentRecord?.id, sentRecord?.freelancerId]);

  const applyImportedText = (incoming: string, sourceLabel: string) => {
    const cleaned = normalizeExtractedText(incoming);
    if (!cleaned) {
      setPasteNotice({
        tone: "warn",
        text: "Nothing readable was found to paste. Try copying text or selecting a document.",
      });
      return;
    }

    const { merged, truncated, originalLength } = mergeImportedText(
      draftInput,
      cleaned,
      CLIENT_MAX_CHAR_LIMIT
    );
    onDraftChange(merged);
    setImportedSources((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: sourceLabel,
        charCount: cleaned.length,
      },
    ]);
    setPasteNotice(
      truncated
        ? {
            tone: "warn",
            text: `Added ${sourceLabel}, trimmed to the ${CLIENT_MAX_CHAR_LIMIT.toLocaleString()}-character limit (from ${originalLength.toLocaleString()} chars).`,
          }
        : {
            tone: "success",
            text: `Added ${sourceLabel} (${cleaned.length.toLocaleString()} characters) to your project message.`,
          }
    );
  };

  const importFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setIsReadingImport(true);
    setPasteNotice(null);

    let runningDraft = draftInput;
    let anyTruncated = false;
    let lastOriginalLength = 0;
    const addedSources: Array<{ id: string; label: string; charCount: number }> = [];
    const errors: string[] = [];

    try {
      for (const file of files) {
        try {
          const doc = await extractTextFromFile(file);
          const { merged, truncated, originalLength } = mergeImportedText(
            runningDraft,
            doc.text,
            CLIENT_MAX_CHAR_LIMIT
          );
          runningDraft = merged;
          if (truncated) {
            anyTruncated = true;
            lastOriginalLength = originalLength;
          }
          addedSources.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            label: doc.fileName,
            charCount: doc.charCount,
          });
        } catch (err) {
          errors.push(
            err instanceof Error ? err.message : `Could not read "${file.name}".`
          );
        }
      }

      if (addedSources.length > 0) {
        onDraftChange(runningDraft);
        setImportedSources((prev) => [...prev, ...addedSources]);
      }

      if (errors.length > 0 && addedSources.length === 0) {
        setPasteNotice({ tone: "error", text: errors[0] });
      } else if (errors.length > 0) {
        setPasteNotice({
          tone: "warn",
          text: `Imported ${addedSources.map((s) => s.label).join(", ")}, but skipped one file: ${errors[0]}`,
        });
      } else if (anyTruncated) {
        setPasteNotice({
          tone: "warn",
          text: `Imported ${addedSources.map((s) => s.label).join(", ")}, trimmed to ${CLIENT_MAX_CHAR_LIMIT.toLocaleString()} characters (from ${lastOriginalLength.toLocaleString()}).`,
        });
      } else if (addedSources.length > 0) {
        const names = addedSources.map((s) => s.label).join(", ");
        setPasteNotice({
          tone: "success",
          text: `Imported ${names} into your project message.`,
        });
      }
    } finally {
      setIsReadingImport(false);
    }
  };

  const extractClipboardFiles = (clipboardData: DataTransfer): File[] => {
    if (clipboardData.files && clipboardData.files.length > 0) {
      return Array.from(clipboardData.files);
    }
    const items = clipboardData.items ? Array.from(clipboardData.items) : [];
    const files: File[] = [];
    for (const item of items) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    return files;
  };

  const handlePasteEvent = (e: ClipboardEvent<HTMLElement>, fromTextarea: boolean) => {
    const files = extractClipboardFiles(e.clipboardData);
    if (files.length > 0) {
      e.preventDefault();
      void importFiles(files);
      return;
    }

    if (fromTextarea) {
      // Let native textarea text paste work normally
      return;
    }

    e.preventDefault();
    const plainText = e.clipboardData.getData("text/plain");
    if (plainText && plainText.trim()) {
      applyImportedText(plainText, "Pasted text");
      return;
    }

    const htmlText = e.clipboardData.getData("text/html");
    if (htmlText && htmlText.trim()) {
      applyImportedText(extractTextFromHtml(htmlText), "Pasted document");
      return;
    }

    setPasteNotice({
      tone: "warn",
      text: `No text or supported file found in your clipboard. Supported files: ${SUPPORTED_FORMATS_LABEL}.`,
    });
  };

  const handlePasteButtonClick = async () => {
    setPasteNotice(null);
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        if (typeof navigator.clipboard.read === "function") {
          try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              if (item.types.includes("text/plain")) {
                const blob = await item.getType("text/plain");
                const text = await blob.text();
                if (text.trim()) {
                  applyImportedText(text, "Pasted text");
                  return;
                }
              }
              if (item.types.includes("text/html")) {
                const blob = await item.getType("text/html");
                const html = await blob.text();
                const text = extractTextFromHtml(html);
                if (text) {
                  applyImportedText(text, "Pasted document");
                  return;
                }
              }
            }
          } catch {
            // Fall through to readText or keyboard paste prompt
          }
        }

        if (typeof navigator.clipboard.readText === "function") {
          const text = await navigator.clipboard.readText();
          if (text.trim()) {
            applyImportedText(text, "Pasted text");
            return;
          }
          setPasteNotice({
            tone: "warn",
            text: "Your clipboard has no plain text. Copy text or a file, then press Ctrl+V / ⌘V inside this paste box.",
          });
          pasteBoxRef.current?.focus();
          return;
        }
      }
    } catch {
      // Browser blocked programmatic clipboard read; guide instant keyboard paste
    }

    pasteBoxRef.current?.focus();
    setPasteNotice({
      tone: "warn",
      text: "Paste box focused — press Ctrl+V (or ⌘V) now to paste text, .txt files, or documents.",
    });
  };

  const handleDropOnPasteBox = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);

    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      void importFiles(files);
      return;
    }

    const draggedText = e.dataTransfer.getData("text/plain");
    if (draggedText && draggedText.trim()) {
      applyImportedText(draggedText, "Dropped text");
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) {
      void importFiles(files);
    }
  };

  const activeQuestion =
    flowStage === "questions" && questions.length > 0 && currentIndex < questions.length
      ? questions[currentIndex]
      : null;

  // Keep custom text input synced when revisiting an already-answered question
  useEffect(() => {
    if (activeQuestion) {
      setCustomAnswer(activeQuestion.answer);
      setCustomError(null);
    }
  }, [activeQuestion?.id]);

  const jumpToQuestionBySourceId = (sourceId: string) => {
    const idx = questions.findIndex((q) => q.id === sourceId);
    if (idx !== -1) {
      setCurrentIndex(idx);
      setFlowStage("questions");
    }
  };

  const advanceToNext = (answeredIndex: number) => {
    const nextIdx = answeredIndex + 1;
    if (nextIdx >= questions.length) {
      setFlowStage("ready");
    } else {
      setCurrentIndex(nextIdx);
    }
  };

  const commitAnswer = (question: GuidedQuestion, rawValue: string) => {
    const clean = rawValue.trim();
    if (!clean) {
      setCustomError(t("client.customErr"));
      return;
    }
    const answerCheck = validateCustomAnswer(clean);
    if (!answerCheck.valid) {
      setCustomError(t("client.customErrGibberish"));
      return;
    }
    setCustomError(null);
    setSkippedIds((prev) => prev.filter((id) => id !== question.id));

    if (question.kind === "unclear") {
      onAnswerUnclear(question.id, clean);
    } else {
      onAnswerMissing(question.id, clean);
    }

    setCustomAnswer("");
    advanceToNext(currentIndex);
  };

  const handleSkip = () => {
    if (!activeQuestion) return;
    setCustomError(null);
    setSkippedIds((prev) =>
      prev.includes(activeQuestion.id) ? prev : [...prev, activeQuestion.id]
    );
    advanceToNext(currentIndex);
  };

  const confirmedCount = questions.filter((q) => q.confirmed).length;

  // --- STEP 1: CLIENT MESSAGE INPUT (NO BRIEF YET) ---
  if (!brief && !isAnalyzing) {
    const charCount = draftInput.length;
    const overLimit = charCount > CLIENT_MAX_CHAR_LIMIT;

    return (
      <div className="max-w-3xl mx-auto w-full flex flex-col gap-6">
        <div className="pb-4 border-b border-[var(--border-hairline)] flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--primary)]">
              {t("client.eyebrow")}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink)] mt-1 text-balance">
              {t("client.heading")}
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">
              {t("client.subheading")}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {DEMO_PRESETS.slice(0, 1).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className="editorial-btn-ghost px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t("client.trySample", { label: translatePhrase(preset.label) })}
              </button>
            ))}
          </div>
        </div>

        <section
          aria-label="Describe your project"
          className="editorial-surface p-5 sm:p-7 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="client-project-message"
              className="text-sm font-bold text-[var(--ink)]"
            >
              {t("client.messageLabel")}
            </label>
            <span
              aria-live="polite"
              className={`font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-full ${
                progressive.definedCount >= 4
                  ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                  : progressive.definedCount >= 2
                  ? "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)]"
                  : "bg-[var(--soft)] text-[var(--ink-secondary)]"
              }`}
            >
              {t("client.detailsDefined", {
                done: progressive.definedCount,
                total: progressive.totalChecks,
              })}
            </span>
          </div>

          {(() => {
            const { inlineGhost, nextWordGhost, nextWordChips } = progressive.smartCompose;
            const showInlineGhost =
              draftInput.length > 0 &&
              isCaretAtEnd &&
              dismissedGhostInput !== draftInput &&
              inlineGhost.length > 0;

            const syncCaretAndScroll = (el: HTMLTextAreaElement) => {
              setIsCaretAtEnd(
                el.selectionStart === el.value.length &&
                  el.selectionEnd === el.value.length
              );
              if (ghostOverlayRef.current) {
                ghostOverlayRef.current.scrollTop = el.scrollTop;
              }
            };

            const applyDraftAndFocusEnd = (nextText: string) => {
              onDraftChange(nextText);
              setDismissedGhostInput(null);
              setIsCaretAtEnd(true);
              window.requestAnimationFrame(() => {
                const el = textareaRef.current;
                if (!el) return;
                el.focus();
                el.setSelectionRange(nextText.length, nextText.length);
                if (ghostOverlayRef.current) {
                  ghostOverlayRef.current.scrollTop = el.scrollTop;
                }
              });
            };

            return (
              <div className="flex flex-col gap-2">
                <div className="relative rounded-xl bg-[var(--bg)] border border-[var(--line)] focus-within:bg-[var(--surface)] focus-within:border-[var(--primary)] transition-colors">
                  {/* Inline Smart Compose Ghost-Text Mirror Layer */}
                  {showInlineGhost && (
                    <div
                      ref={ghostOverlayRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 p-4 text-sm sm:text-base leading-relaxed whitespace-pre-wrap break-words overflow-hidden"
                    >
                      <span className="invisible">{draftInput}</span>
                      <span className="text-[var(--ink-secondary)]/55">
                        {inlineGhost}
                      </span>
                      <span className="ml-1.5 inline-block align-baseline px-1.5 py-px rounded border border-[var(--line)]/65 bg-[var(--soft)]/55 font-mono-tabular text-[10px] leading-tight text-[var(--ink-secondary)]">
                        Tab
                      </span>
                    </div>
                  )}

                  <textarea
                    ref={textareaRef}
                    id="client-project-message"
                    rows={5}
                    value={draftInput}
                    onChange={(e) => {
                      onDraftChange(e.target.value);
                      setDismissedGhostInput(null);
                      syncCaretAndScroll(e.target);
                    }}
                    onScroll={(e) => {
                      if (ghostOverlayRef.current) {
                        ghostOverlayRef.current.scrollTop = e.currentTarget.scrollTop;
                      }
                    }}
                    onSelect={(e) => syncCaretAndScroll(e.currentTarget)}
                    onClick={(e) => syncCaretAndScroll(e.currentTarget)}
                    onKeyUp={(e) => syncCaretAndScroll(e.currentTarget)}
                    onFocus={(e) => syncCaretAndScroll(e.currentTarget)}
                    onPaste={(e) => handlePasteEvent(e, true)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && showInlineGhost) {
                        e.preventDefault();
                        setDismissedGhostInput(draftInput);
                        return;
                      }
                      if (e.key === "Tab" && showInlineGhost) {
                        e.preventDefault();
                        applyDraftAndFocusEnd(`${draftInput}${inlineGhost}`);
                        return;
                      }
                      if (
                        e.key === "ArrowRight" &&
                        showInlineGhost &&
                        nextWordGhost &&
                        e.currentTarget.selectionStart === draftInput.length &&
                        e.currentTarget.selectionEnd === draftInput.length
                      ) {
                        e.preventDefault();
                        applyDraftAndFocusEnd(`${draftInput}${nextWordGhost}`);
                        return;
                      }
                      if (
                        e.key === "Tab" &&
                        draftInput.trim().length > 0 &&
                        progressive.suggestions.length > 0
                      ) {
                        e.preventDefault();
                        const idx = starterIndex % progressive.suggestions.length;
                        applyDraftAndFocusEnd(progressive.suggestions[idx].text);
                      }
                    }}
                    placeholder={t("client.placeholder")}
                    className="relative z-10 w-full p-4 rounded-xl bg-transparent text-sm sm:text-base text-[var(--ink)] leading-relaxed focus:outline-none resize-y"
                  />
                </div>

                {/* Live Next-Word Predictive Bar (Smart Compose) */}
                {draftInput.trim().length > 0 &&
                  (nextWordChips.length > 0 || showInlineGhost) && (
                    <div
                      aria-label={t("client.smartComposeActive")}
                      className="flex flex-wrap items-center justify-between gap-2 px-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[var(--primary)]">
                          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{t("client.nextWord")}</span>
                        </span>
                        {nextWordChips.map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => applyDraftAndFocusEnd(chip.applyText)}
                            className="px-2.5 py-1 rounded-full bg-[var(--soft)]/60 hover:bg-[var(--primary)] text-[var(--ink)] hover:text-[var(--on-primary)] border border-[var(--line)]/70 hover:border-[var(--primary)] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                      {showInlineGhost && (
                        <span className="font-mono-tabular text-[11px] text-[var(--ink-secondary)]">
                          {t("client.smartComposeHint")}
                        </span>
                      )}
                    </div>
                  )}
              </div>
            );
          })()}

          {/* Paste Box for Clipboard Text, .txt Files & Documents */}
          <div
            ref={pasteBoxRef}
            tabIndex={0}
            role="region"
            aria-label={t("client.pasteTitle")}
            onPaste={(e) => handlePasteEvent(e, false)}
            onDragOver={(e) => {
              e.preventDefault();
              if (!isDraggingFiles) setIsDraggingFiles(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
              setIsDraggingFiles(false);
            }}
            onDrop={handleDropOnPasteBox}
            className={`rounded-xl border border-dashed p-3.5 sm:p-4 transition-colors flex flex-col gap-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
              isDraggingFiles
                ? "border-[var(--primary)] bg-[var(--status-confirmed-bg)]"
                : "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--primary)]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_DOCUMENT_TYPES}
              onChange={handleFileInputChange}
              className="sr-only"
              aria-label={t("client.browseBtn")}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--primary)] shrink-0 mt-0.5">
                  {isReadingImport ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[var(--ink)]">
                    {isDraggingFiles
                      ? t("client.pasteDropTitle")
                      : isReadingImport
                      ? t("client.pasteReading")
                      : t("client.pasteTitle")}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[var(--ink-secondary)] leading-relaxed mt-0.5">
                    {t("client.pasteHelpPre")}{" "}
                    <span className="font-mono-tabular font-semibold text-[var(--ink)]">
                      Ctrl+V / ⌘V
                    </span>
                    {t("client.pasteHelpMid")}{" "}
                    <span className="font-mono-tabular text-[var(--ink)]">
                      {SUPPORTED_FORMATS_LABEL}
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isReadingImport}
                  onClick={() => void handlePasteButtonClick()}
                  className="editorial-btn-ghost px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                  <span>{t("client.pasteBtn")}</span>
                </button>
                <button
                  type="button"
                  disabled={isReadingImport}
                  onClick={() => fileInputRef.current?.click()}
                  className="editorial-btn-ghost px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                  <span>{t("client.browseBtn")}</span>
                </button>
              </div>
            </div>

            {importedSources.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-soft)]">
                <span className="text-[11px] font-mono-tabular font-bold text-[var(--ink-secondary)]">
                  {t("client.imported")}
                </span>
                {importedSources.map((src) => (
                  <span
                    key={src.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--status-confirmed-bg)] border border-[var(--status-confirmed-border)]/45 text-[11px] font-semibold text-[var(--status-confirmed-text)] max-w-full"
                  >
                    <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[180px]">{src.label}</span>
                    <span className="font-mono-tabular opacity-80 shrink-0">
                      {src.charCount.toLocaleString()} {t("client.chars")}
                    </span>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onDraftChange("");
                    setImportedSources([]);
                    setPasteNotice(null);
                  }}
                  className="ml-auto text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] underline underline-offset-2 cursor-pointer"
                >
                  {t("client.clearMessage")}
                </button>
              </div>
            )}

            {pasteNotice && (
              <div
                role={pasteNotice.tone === "error" ? "alert" : "status"}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-start justify-between gap-2 border ${
                  pasteNotice.tone === "success"
                    ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-[var(--status-confirmed-border)]/40"
                    : pasteNotice.tone === "warn"
                    ? "bg-[var(--status-unclear-bg)] text-[var(--status-unclear-text)] border-[var(--status-unclear-border)]/45"
                    : "bg-[var(--status-missing-bg)] text-[var(--status-missing-text)] border-[var(--status-missing-border)]/45"
                }`}
              >
                <span className="leading-relaxed">{pasteNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setPasteNotice(null)}
                  aria-label={t("lang.close")}
                  className="p-0.5 rounded hover:opacity-75 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Live Statement Definition Progress Strip */}
          <div
            aria-label="Statement clarity checklist"
            className="flex flex-wrap items-center gap-2"
          >
            {progressive.checklist.map((item) => (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  item.defined
                    ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border-[var(--status-confirmed-border)]"
                    : "bg-[var(--bg)] text-[var(--ink-secondary)] border-[var(--border-soft)]"
                }`}
              >
                {item.defined ? (
                  <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--line)] shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>{translatePhrase(item.label)}</span>
              </span>
            ))}
          </div>

          {/* One-Tap Progressive Refinement Chips */}
          {progressive.refinementChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono-tabular font-bold text-[var(--ink-secondary)]">
                {t("client.defineFurther")}
              </span>
              {progressive.refinementChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    onDraftChange(appendRefinementToDraft(draftInput, chip.addition));
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--primary)] hover:bg-[var(--soft)] text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-[var(--primary)] shrink-0" aria-hidden="true" />
                  <span>{chip.label.replace(/^\+\s*/, "")}</span>
                </button>
              ))}
            </div>
          )}

          {/* Compact Single-Slot Starter / Matching Statement Suggestion */}
          {progressive.suggestions.length > 0 ? (() => {
            const safeIdx = starterIndex % progressive.suggestions.length;
            const activeSuggestion = progressive.suggestions[safeIdx];
            const hasMultiple = progressive.suggestions.length > 1;
            const hasActiveInlineGhost =
              draftInput.length > 0 &&
              isCaretAtEnd &&
              dismissedGhostInput !== draftInput &&
              progressive.smartCompose.inlineGhost.length > 0;

            return (
              <div
                aria-label="Live statement suggestion"
                className="rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] p-3 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                    <Wand2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{progressive.stageLabel}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {draftInput.trim().length > 0 && !hasActiveInlineGhost && (
                      <span className="hidden sm:inline font-mono-tabular text-[11px] text-[var(--ink-secondary)]">
                        {t("client.tabHint")}
                      </span>
                    )}
                    {hasMultiple && (
                      <button
                        type="button"
                        onClick={() =>
                          setStarterIndex(
                            (prev) => (prev + 1) % progressive.suggestions.length
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] hover:border-[var(--primary)] text-[11px] font-mono-tabular font-semibold text-[var(--ink-secondary)] hover:text-[var(--primary)] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          {t("client.nextStarter")} ({safeIdx + 1}/
                          {progressive.suggestions.length})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <button
                  key={activeSuggestion.id}
                  type="button"
                  onClick={() => {
                    onDraftChange(activeSuggestion.text);
                    setDismissedGhostInput(null);
                    setIsCaretAtEnd(true);
                    textareaRef.current?.focus();
                  }}
                  className="group w-full text-left px-3 py-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] hover:border-[var(--primary)] transition-colors flex flex-col gap-1 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--primary)]">
                      {draftInput.trim().length > 0 && !hasActiveInlineGhost && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--soft)] font-mono-tabular text-[10px] text-[var(--ink)]">
                          TAB
                        </span>
                      )}
                      <span>{activeSuggestion.tag}</span>
                    </span>
                    <span className="text-[11px] text-[var(--status-confirmed-text)] font-medium">
                      {activeSuggestion.benefit}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--ink)] leading-snug group-hover:text-[var(--primary)] transition-colors line-clamp-2">
                    &ldquo;{activeSuggestion.text}&rdquo;
                  </p>
                </button>
              </div>
            );
          })() : (
            <div className="rounded-xl bg-[var(--status-confirmed-bg)] border border-[var(--status-confirmed-border)] px-4 py-3 text-xs sm:text-sm text-[var(--status-confirmed-text)] font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t("client.wellDefined")}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span
              className={`font-mono-tabular text-xs ${
                overLimit
                  ? "text-[var(--status-missing-text)] font-bold"
                  : "text-[var(--ink-secondary)]"
              }`}
            >
              {t("client.charCounter", {
                count: charCount.toLocaleString(),
                max: CLIENT_MAX_CHAR_LIMIT.toLocaleString(),
              })}
            </span>

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              disabled={overLimit}
              onClick={onAnalyze}
              className="editorial-btn-primary px-6 py-3 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t("client.startGuided")}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </motion.button>
          </div>

          {(() => {
            const liveGibberish = !inputError ? detectLiveGibberishWords(draftInput) : [];
            const activeError =
              inputError ??
              (liveGibberish.length > 0
                ? t("client.liveGibberishWarn", {
                    words: liveGibberish.map((w) => `“${w}”`).join(", "),
                  })
                : null);
            if (!activeError) return null;
            return (
              <div
                role="alert"
                className="px-4 py-3 rounded-xl bg-[var(--status-missing-bg)] border border-[var(--status-missing-border)] text-[var(--status-missing-text)] text-xs sm:text-sm font-semibold flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{activeError}</span>
              </div>
            );
          })()}
        </section>

        {/* Returning Client: Reopen Live Cross-Device Briefs */}
        {clientCloudBriefs.length > 0 && onSelectClientCloudBrief && (
          <section
            aria-label={t("live.myLiveBriefs")}
            className="editorial-sheet p-5 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)] inline-flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[var(--primary)] shrink-0" aria-hidden="true" />
                  <span>{t("live.myLiveBriefs")}</span>
                </h3>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  {t("live.myLiveBriefsSub")}
                </p>
              </div>
              {firebaseUser && onSignOutGoogle && (
                <button
                  type="button"
                  onClick={() => void onSignOutGoogle()}
                  className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>{t("live.signOut")}</span>
                </button>
              )}
            </div>

            <ul className="flex flex-col gap-2">
              {clientCloudBriefs.slice(0, 6).map((item) => (
                <li key={item.shareCode}>
                  <button
                    type="button"
                    onClick={() => onSelectClientCloudBrief(item)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] hover:border-[var(--primary)] transition-colors flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
                          {item.title}
                        </span>
                        <span className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--ink-secondary)]">
                          {item.shareCode}
                        </span>
                        <span className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]">
                          {translatePhrase(item.deliveryStatus)}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[var(--primary)] inline-flex items-center gap-1 shrink-0">
                      <span>{t("live.openLiveBrief")}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Persistent Client Request History on Step 1 */}
        {clientHistory.length > 0 && (
          <ClientRequestHistoryPanel
            items={clientHistory}
            onSelectItem={onSelectHistoryItem}
          />
        )}
      </div>
    );
  }

  // --- LOADING STATE WHILE ANALYZING ---
  if (isAnalyzing) {
    return (
      <div className="max-w-3xl mx-auto w-full editorial-surface p-8 sm:p-10 flex flex-col items-center text-center gap-4">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" aria-hidden="true" />
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--ink)]">
            {t("client.reviewingTitle")}
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            {t("client.reviewingDesc")}
          </p>
        </div>
      </div>
    );
  }

  if (!brief) return null;

  const showReviewStep = flowStage === "review" && questions.length > 0;
  const showEndScreen = flowStage === "ready" || questions.length === 0;
  const activeWordId =
    flowStage === "questions" && activeQuestion?.kind === "unclear" ? activeQuestion.id : null;
  const progressStep = showEndScreen ? questions.length : Math.min(currentIndex + 1, questions.length);
  const progressPercent =
    questions.length > 0
      ? Math.round(((showEndScreen ? questions.length : currentIndex + 1) / questions.length) * 100)
      : 100;

  const unclearRemaining = brief.unclear.filter((u) => !u.clarification.trim()).length;
  const confirmedWordsCount =
    brief.confirmed.length + brief.unclear.filter((u) => u.clarification.trim().length > 0).length;
  const missingRemaining = brief.missing.filter((m) => !m.resolved).length;
  const meterColor =
    readiness.percentage >= 80
      ? "var(--ok)"
      : readiness.percentage >= 45
      ? "var(--primary)"
      : "var(--warn)";

  return (
    <div className="max-w-3xl mx-auto w-full flex flex-col gap-6">
      {manualBanner && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-[var(--status-unclear-text)] text-xs sm:text-sm font-medium flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{manualBanner}</span>
        </div>
      )}

      {/* LIVE BRIEF READINESS METER */}
      <section
        aria-label={t("client.briefReadiness")}
        className="editorial-sheet p-5 flex flex-col gap-2.5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <span className="text-xs font-bold text-[var(--primary)]">
              {t("client.briefReadiness")}
            </span>
            <span className="font-mono-tabular text-2xl font-extrabold text-[var(--ink)]">
              {readiness.percentage}%
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)] font-mono-tabular">
            <span className="font-semibold text-[var(--status-confirmed-text)]">
              {t("client.confirmedCount", { count: confirmedWordsCount })}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[var(--status-unclear-text)]">
              {t("client.vagueCount", { count: unclearRemaining })}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t("client.missingCount", { count: missingRemaining })}</span>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={t("client.briefReadiness")}
          aria-valuenow={readiness.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 w-full rounded-full bg-[var(--soft)] overflow-hidden"
        >
          <motion.div
            initial={false}
            animate={{ scaleX: Math.max(0.03, readiness.percentage / 100) }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: "left", backgroundColor: meterColor }}
            className="w-full h-full rounded-full"
          />
        </div>
      </section>

      {/* 1. CLIENT'S ORIGINAL MESSAGE AT THE TOP WITH CONFIRMED & VAGUE WORDS HIGHLIGHTED */}
      <section
        aria-labelledby="client-original-message-heading"
        className="editorial-surface p-5 sm:p-6 flex flex-col gap-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--primary)]">
              {t("client.yourOriginal")}
            </p>
            <h2
              id="client-original-message-heading"
              className="text-base sm:text-lg font-extrabold text-[var(--ink)]"
            >
              {t("client.highlightedTitle")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-[var(--status-confirmed-text)]">
              {t("client.confirmed")}
            </span>
            <span aria-hidden="true" className="text-[var(--line)]">
              ·
            </span>
            <span className="font-semibold text-[var(--status-unclear-text)]">
              {t("client.vaguePhrase")}
            </span>
            <button
              type="button"
              onClick={onRequestReset}
              className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t("client.startOver")}</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-base sm:text-lg leading-relaxed text-[var(--ink)]">
          <HighlightedClientMessage
            text={brief.original}
            brief={brief}
            activeQuestionId={activeWordId}
            onSelectUnclear={jumpToQuestionBySourceId}
          />
        </div>
      </section>

      {/* STEP A: HIGHLIGHT OVERVIEW -> STEP B: ONE QUESTION AT A TIME -> STEP C: YOUR BRIEF IS READY */}
      <AnimatePresence mode="wait">
        {showReviewStep ? (
          <motion.section
            key="client-highlight-review"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-labelledby="highlight-review-heading"
            className="editorial-sheet p-5 sm:p-7 flex flex-col gap-6"
          >
            <div>
              <h3
                id="highlight-review-heading"
                className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)]"
              >
                {brief.unclear.length === 0
                  ? t("client.noVagueTitle")
                  : t("client.spottedTitle")}
              </h3>
              <p className="text-sm text-[var(--ink-secondary)] mt-1">
                {brief.unclear.length === 0
                  ? t("client.spottedSubClear", { count: questions.length })
                  : t("client.spottedSubVague", { count: questions.length })}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border-soft)]">
              {/* Confirmed words — green theme surface */}
              <div className="p-4 sm:p-5 rounded-xl bg-[var(--status-confirmed-bg)] border border-[var(--status-confirmed-border)]/45 flex flex-col gap-2.5">
                <div className="text-xs font-bold text-[var(--status-confirmed-text)]">
                  {t("client.confirmedWords", { count: brief.confirmed.length })}
                </div>
                {brief.confirmed.length === 0 ? (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {t("client.noConfirmedYet")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {brief.confirmed.map((c) => (
                      <li key={c.id} className="text-sm text-[var(--ink)] leading-snug">
                        <span className="font-semibold text-[var(--status-confirmed-text)]">
                          &ldquo;{c.quote}&rdquo;
                        </span>
                        <span className="text-xs text-[var(--ink-secondary)] block mt-0.5">
                          {c.requirement}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Vague words to clarify — red theme surface */}
              <div
                className={`p-4 sm:p-5 rounded-xl border flex flex-col gap-2.5 ${
                  brief.unclear.length === 0
                    ? "bg-[var(--status-confirmed-bg)] border-[var(--status-confirmed-border)]/45"
                    : "bg-[var(--status-missing-bg)] border-[var(--status-missing-border)]/45"
                }`}
              >
                <div
                  className={`text-xs font-bold ${
                    brief.unclear.length === 0
                      ? "text-[var(--status-confirmed-text)]"
                      : "text-[var(--status-missing-text)]"
                  }`}
                >
                  {t("client.vagueWords", { count: brief.unclear.length })}
                </div>
                {brief.unclear.length === 0 ? (
                  <p className="text-xs font-medium text-[var(--status-confirmed-text)]">
                    {t("client.noVagueSub", { count: questions.length })}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {brief.unclear.map((u) => {
                      const isDone = u.clarification.trim().length > 0;
                      return (
                        <li key={u.id} className="text-sm text-[var(--ink)] leading-snug">
                          <button
                            type="button"
                            onClick={() => jumpToQuestionBySourceId(u.id)}
                            className={`font-semibold text-left hover:underline cursor-pointer ${
                              isDone
                                ? "text-[var(--status-confirmed-text)]"
                                : "text-[var(--status-missing-text)]"
                            }`}
                          >
                            &ldquo;{u.quote}&rdquo;
                          </button>
                          <span className="text-xs text-[var(--ink-secondary)] block mt-0.5">
                            {isDone
                              ? `${t("client.clientConfirmedPrefix")} ${u.clarification}`
                              : u.reason}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--ink-secondary)] font-mono-tabular">
                {t("client.quickQSummary", { count: questions.length })}
              </span>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setCurrentIndex(0);
                  setFlowStage("questions");
                }}
                className="editorial-btn-primary px-6 py-3 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {brief.unclear.length === 0
                    ? t("client.answerMissing", { count: questions.length })
                    : t("client.startClarifying", { count: questions.length })}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </motion.button>
            </div>
          </motion.section>
        ) : !showEndScreen && activeQuestion ? (
          <motion.section
            key={activeQuestion.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-labelledby="guided-question-heading"
            className="editorial-sheet p-5 sm:p-7 flex flex-col gap-5"
          >
            {/* Progress Row: "3 of 7" + Bar */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-bold text-[var(--primary)]">
                  {t("client.stepOf", { step: progressStep, total: questions.length })}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  {activeQuestion.quote ? (
                    <>
                      {t("client.clarifyingWord")}{" "}
                      <strong className="text-[var(--ink)]">
                        &ldquo;{activeQuestion.quote}&rdquo;
                      </strong>
                    </>
                  ) : (
                    activeQuestion.topic
                  )}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Question progress"
                aria-valuenow={progressStep}
                aria-valuemin={1}
                aria-valuemax={questions.length}
                className="h-2 w-full rounded-full bg-[var(--soft)] overflow-hidden"
              >
                <div
                  style={{ width: `${progressPercent}%` }}
                  className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                />
              </div>
            </div>

            {/* Question Prompt */}
            <div className="flex flex-col gap-1.5">
              <h3
                id="guided-question-heading"
                className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)] text-balance"
              >
                {activeQuestion.question}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                {activeQuestion.helper}
              </p>
            </div>

            {/* 3–4 Tap Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeQuestion.options.map((option) => {
                const isSelected =
                  activeQuestion.confirmed &&
                  activeQuestion.answer.trim().toLowerCase() === option.toLowerCase();

                return (
                  <motion.button
                    key={option}
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => commitAnswer(activeQuestion, option)}
                    className={`min-h-[48px] px-4 py-3 rounded-xl border text-left text-sm font-semibold transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-[var(--status-confirmed-bg)] border-[var(--status-confirmed-border)] text-[var(--status-confirmed-text)]"
                        : "bg-[var(--bg)] border-[var(--border-soft)] text-[var(--ink)] hover:border-[var(--primary)] hover:bg-[var(--soft)]/45"
                    }`}
                  >
                    <span>{option}</span>
                    {isSelected ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowRight
                        className="w-4 h-4 shrink-0 text-[var(--ink-secondary)]"
                        aria-hidden="true"
                      />
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Custom Client Answer Input + Skip */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitAnswer(activeQuestion, customAnswer);
              }}
              className="pt-4 border-t border-[var(--border-soft)] flex flex-col gap-3"
            >
              <label
                htmlFor="guided-custom-answer"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                {t("client.ownWordsLabel")}
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="guided-custom-answer"
                  type="text"
                  maxLength={400}
                  value={customAnswer}
                  onChange={(e) => {
                    setCustomAnswer(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  placeholder={t("client.ownWordsPlaceholder")}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:border-[var(--primary)]"
                />
                <button
                  type="submit"
                  className="editorial-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t("client.confirmNext")}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {customError && (
                <p role="alert" className="text-xs font-semibold text-[var(--status-missing-text)]">
                  {customError}
                </p>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (currentIndex === 0) {
                      setFlowStage("review");
                    } else {
                      setCurrentIndex((prev) => Math.max(0, prev - 1));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {currentIndex === 0 ? t("client.backHighlights") : t("client.previous")}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="editorial-btn-ghost px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t("client.skip")}
                </button>
              </div>
            </form>
          </motion.section>
        ) : (
          /* 5 & 6. COMPLETION SCREEN: "YOUR BRIEF IS READY" + "CHOOSE A FREELANCER" + LIVE STATUS */
          <motion.section
            key="client-brief-ready"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-labelledby="brief-ready-heading"
            className="editorial-sheet p-6 sm:p-8 flex flex-col gap-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--border-soft)]">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3
                    id="brief-ready-heading"
                    className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink)]"
                  >
                    {t("client.readyTitle")}
                  </h3>
                  <p className="text-sm text-[var(--ink-secondary)] mt-1">
                    {questions.length === 0
                      ? t("client.readyAllClear")
                      : t("client.readySummary", {
                          done: confirmedCount,
                          total: questions.length,
                        })}
                  </p>
                </div>
              </div>

              <button
                type="button"
                title={t("pdf.exportTitle")}
                onClick={() => {
                  const activeBrief = activeCloudBrief?.brief ?? sentRecord?.brief ?? brief;
                  if (!activeBrief) return;
                  const pickedFreelancer =
                    activeCloudBrief?.freelancerName ||
                    sentRecord?.freelancerName ||
                    rankedFreelancers.find(
                      (r) => r.freelancer.id === selectedFreelancerId
                    )?.freelancer.name;
                  exportBrandedBriefPdf({
                    brief: activeBrief,
                    projectTitle: activeCloudBrief?.title ?? sentRecord?.title,
                    clientName:
                      activeCloudBrief?.clientName ?? sentRecord?.clientName ?? "Client",
                    freelancerName: pickedFreelancer,
                    deliveryStatus:
                      activeCloudBrief?.deliveryStatus ??
                      sentRecord?.status ??
                      "Ready for Sign-Off",
                    sentAt: activeCloudBrief?.createdAt ?? sentRecord?.sentAt,
                    acceptedAt:
                      activeCloudBrief?.stage === "ACCEPTED" ||
                      activeCloudBrief?.stage === "IN_PROGRESS" ||
                      activeCloudBrief?.stage === "DELIVERED"
                        ? activeCloudBrief.updatedAt
                        : sentRecord?.status === "Accepted"
                        ? sentRecord.updatedAt
                        : undefined,
                    freelancerQuestions: sentRecord?.freelancerQuestions,
                  });
                  setPdfExported(true);
                  window.setTimeout(() => setPdfExported(false), 2400);
                }}
                className="editorial-btn-ghost px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {pdfExported ? (
                  <Check
                    className="w-3.5 h-3.5 text-[var(--status-confirmed-text)] shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Download
                    className="w-3.5 h-3.5 text-[var(--primary)] shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>{pdfExported ? t("pdf.exported") : t("pdf.exportBtn")}</span>
              </button>
            </div>

            {/* LIVE CROSS-DEVICE SHARE LINK, ACCESS CODE & REAL-TIME SYNC */}
            {activeCloudBrief && firebaseUser ? (
              <LiveCollaborationPanel
                cloudBrief={activeCloudBrief}
                role="client"
                user={firebaseUser}
                onNotify={onNotify}
              />
            ) : (
              onPublishLiveBrief && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[var(--status-confirmed-bg)] text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                      <Globe className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] uppercase tracking-wide block mb-0.5">
                        {t("client.option1Badge")}
                      </span>
                      <h4 className="text-sm sm:text-base font-extrabold text-[var(--ink)]">
                        {t("live.publishTitle")}
                      </h4>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                        {t("live.publishDesc")}
                      </p>
                      {firebaseUser && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-[var(--ink-secondary)]">
                          <span>
                            {t("live.signedInAs", {
                              name:
                                firebaseUser.displayName ||
                                firebaseUser.email ||
                                "Google",
                            })}
                          </span>
                          {onSignOutGoogle && (
                            <button
                              type="button"
                              onClick={() => void onSignOutGoogle()}
                              className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline cursor-pointer"
                            >
                              <LogOut className="w-3 h-3" aria-hidden="true" />
                              <span>{t("live.signOut")}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isPublishingLive}
                    onClick={() => {
                      const pickedName = rankedFreelancers.find(
                        (r) => r.freelancer.id === selectedFreelancerId
                      )?.freelancer.name;
                      void onPublishLiveBrief(pickedName);
                    }}
                    className="editorial-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {isPublishingLive ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isPublishingLive
                        ? t("live.publishing")
                        : firebaseUser
                        ? t("live.publishBtn")
                        : t("live.signInAndPublish")}
                    </span>
                  </button>
                </div>
              )
            )}

            {/* SENT CONFIRMATION + STATUS TRACKER (Sent -> Viewed -> Accepted / Declined) */}
            {sentRecord && (
              <div
                role="status"
                className={`p-4 sm:p-5 rounded-2xl border flex flex-col gap-4 overflow-hidden ${
                  sentRecord.status === "Declined"
                    ? "bg-[var(--status-missing-bg)] border-[var(--status-missing-border)]"
                    : "bg-[var(--status-confirmed-bg)] border-[var(--status-confirmed-border)]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {sentRecord.status === "Accepted" ? (
                      <CheckCircle2
                        className="w-5 h-5 shrink-0 text-[var(--status-confirmed-text)] mt-0.5"
                        aria-hidden="true"
                      />
                    ) : sentRecord.status === "Declined" ? (
                      <XCircle
                        className="w-5 h-5 shrink-0 text-[var(--status-missing-text)] mt-0.5"
                        aria-hidden="true"
                      />
                    ) : sentRecord.status === "Viewed" ? (
                      <Eye
                        className="w-5 h-5 shrink-0 text-[var(--primary)] mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Send
                        className="w-5 h-5 shrink-0 text-[var(--status-confirmed-text)] mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm sm:text-base font-extrabold break-words ${
                          sentRecord.status === "Declined"
                            ? "text-[var(--status-missing-text)]"
                            : "text-[var(--status-confirmed-text)]"
                        }`}
                      >
                        {formatBriefConfirmationCopy(sentRecord)}
                      </p>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        {t("client.statusAutoUpdate", { name: sentRecord.freelancerName })}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`font-mono-tabular text-xs font-bold px-3 py-1 rounded-full shrink-0 ${
                      sentRecord.status === "Accepted"
                        ? "bg-[var(--ok)] text-[var(--on-primary)]"
                        : sentRecord.status === "Declined"
                        ? "bg-[var(--bad)] text-[var(--on-primary)]"
                        : "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border-soft)]"
                    }`}
                  >
                    {t("client.statusPrefix")} {translatePhrase(sentRecord.status)}
                  </span>
                </div>

                {/* Brief Status Progression: Sent -> Viewed -> Accepted or Declined */}
                <ol
                  aria-label="Brief delivery status"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-[var(--border-soft)]"
                >
                  {(
                    [
                      { key: "Sent", label: t("client.statusSent"), reached: true },
                      {
                        key: "Viewed",
                        label: t("client.statusViewed"),
                        reached:
                          sentRecord.status === "Viewed" ||
                          sentRecord.status === "Accepted" ||
                          sentRecord.status === "Declined",
                      },
                      {
                        key: "Decision",
                        label:
                          sentRecord.status === "Declined"
                            ? t("client.statusDeclined")
                            : t("client.statusAccepted"),
                        reached:
                          sentRecord.status === "Accepted" || sentRecord.status === "Declined",
                        declined: sentRecord.status === "Declined",
                      },
                    ] as Array<{
                      key: string;
                      label: string;
                      reached: boolean;
                      declined?: boolean;
                    }>
                  ).map((step, index) => (
                    <li
                      key={step.key}
                      className={`min-w-0 px-3 py-2.5 sm:py-2 rounded-xl border flex items-center gap-2 text-xs font-bold ${
                        step.declined
                          ? "bg-[var(--surface)] border-[var(--status-missing-border)] text-[var(--status-missing-text)]"
                          : step.reached
                          ? "bg-[var(--surface)] border-[var(--status-confirmed-border)] text-[var(--status-confirmed-text)]"
                          : "bg-[var(--bg)]/70 border-[var(--border-soft)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      <span className="font-mono-tabular text-[11px] shrink-0">0{index + 1}</span>
                      {step.declined ? (
                        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : step.reached ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden="true" />
                      )}
                      <span className="truncate">{step.label}</span>
                    </li>
                  ))}
                </ol>

                {sentRecord.freelancerQuestions.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-soft)] flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                      <MessageSquare className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
                      <span>{t("client.questionsFrom", { name: sentRecord.freelancerName })}</span>
                    </div>
                    <ul className="flex flex-col gap-1.5">
                      {sentRecord.freelancerQuestions.map((fq) => (
                        <li
                          key={fq.id}
                          className="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] text-xs sm:text-sm text-[var(--ink)]"
                        >
                          &ldquo;{fq.text}&rdquo;
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Actions: View or Copy the exact brief sent to the freelancer */}
                <div className="pt-3 border-t border-[var(--border-soft)] flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    aria-expanded={showSentBrief}
                    onClick={() => setShowSentBrief((prev) => !prev)}
                    className={`px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      showSentBrief ? "editorial-btn-primary" : "editorial-btn-ghost bg-[var(--surface)]"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {showSentBrief ? t("client.hideSentBrief") : t("client.viewSentBrief")}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const sb = sentRecord.brief;
                      const score = calculateReadiness(sb).percentage;
                      const confirmedLines = sb.confirmed.map(
                        (c) => `- ${c.requirement} ("${c.quote}")`
                      );
                      const clarifiedLines = sb.unclear
                        .filter((u) => u.clarification.trim().length > 0)
                        .map((u) => `- "${u.quote}": ${u.clarification.trim()} (Client confirmed)`);
                      const answeredMissing = sb.missing
                        .filter((m) => m.resolved && m.answer.trim().length > 0)
                        .map((m) => `- ${m.category}: ${m.answer.trim()} (Client confirmed)`);
                      const openItems = [
                        ...sb.unclear
                          .filter((u) => !u.clarification.trim())
                          .map((u) => `- "${u.quote}" (open for discussion)`),
                        ...sb.missing
                          .filter((m) => !m.resolved || !m.answer.trim())
                          .map((m) => `- ${m.category} (open for discussion)`),
                      ];
                      const lines = [
                        `PROJECT BRIEF SENT TO ${sentRecord.freelancerName.toUpperCase()}`,
                        `Status: ${sentRecord.status} | Readiness: ${score}%`,
                        "",
                        "ORIGINAL REQUEST:",
                        sb.original,
                        "",
                        "CONFIRMED DETAILS:",
                        ...(confirmedLines.length + clarifiedLines.length + answeredMissing.length > 0
                          ? [...confirmedLines, ...clarifiedLines, ...answeredMissing]
                          : ["- See original request above."]),
                        ...(openItems.length > 0 ? ["", "OPEN TO DISCUSS:", ...openItems] : []),
                      ].join("\n");

                      try {
                        await navigator.clipboard.writeText(lines);
                        setCopiedSentBrief(true);
                        window.setTimeout(() => setCopiedSentBrief(false), 2000);
                      } catch {
                        // Clipboard may be blocked in restricted contexts
                      }
                    }}
                    className="editorial-btn-ghost bg-[var(--surface)] px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedSentBrief ? (
                      <Check className="w-3.5 h-3.5 text-[var(--status-confirmed-text)] shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {copiedSentBrief ? t("client.copiedBrief") : t("client.copySentBrief")}
                    </span>
                  </button>

                  <button
                    type="button"
                    title={t("pdf.exportTitle")}
                    onClick={() => {
                      exportBrandedBriefPdf({
                        brief: sentRecord.brief,
                        projectTitle: sentRecord.title,
                        clientName: sentRecord.clientName || "Client",
                        freelancerName: sentRecord.freelancerName,
                        deliveryStatus: sentRecord.status,
                        sentAt: sentRecord.sentAt,
                        acceptedAt:
                          sentRecord.status === "Accepted"
                            ? sentRecord.updatedAt
                            : undefined,
                        freelancerQuestions: sentRecord.freelancerQuestions,
                      });
                      setPdfExported(true);
                      window.setTimeout(() => setPdfExported(false), 2400);
                    }}
                    className="editorial-btn-ghost bg-[var(--surface)] px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {pdfExported ? (
                      <Check
                        className="w-3.5 h-3.5 text-[var(--status-confirmed-text)] shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <Download
                        className="w-3.5 h-3.5 text-[var(--primary)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>{pdfExported ? t("pdf.exported") : t("pdf.exportBtn")}</span>
                  </button>
                </div>

                {/* Expandable Full Snapshot of the Exact Brief Sent to the Freelancer */}
                <AnimatePresence initial={false}>
                  {showSentBrief && (() => {
                    const sentBrief = sentRecord.brief;
                    const sentMetrics = calculateReadiness(sentBrief);
                    const clarifiedUnclear = sentBrief.unclear.filter(
                      (u) => u.clarification.trim().length > 0
                    );
                    const openUnclear = sentBrief.unclear.filter(
                      (u) => u.clarification.trim().length === 0
                    );
                    const answeredMissing = sentBrief.missing.filter(
                      (m) => m.resolved && m.answer.trim().length > 0
                    );
                    const openMissing = sentBrief.missing.filter(
                      (m) => !m.resolved || m.answer.trim().length === 0
                    );
                    const sentDate = (() => {
                      try {
                        return new Date(sentRecord.sentAt).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        });
                      } catch {
                        return "Just now";
                      }
                    })();

                    return (
                      <motion.div
                        key="sent-brief-snapshot"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-1 rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-5 flex flex-col gap-5">
                          <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-soft)]">
                            <div>
                              <span className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] uppercase tracking-wide">
                                {t("client.exactCopySent", { name: sentRecord.freelancerName })}
                              </span>
                              <h4 className="text-base sm:text-lg font-extrabold text-[var(--ink)] mt-0.5">
                                {sentRecord.title}
                              </h4>
                              <p className="text-xs text-[var(--ink-secondary)] mt-0.5 font-mono-tabular">
                                {t("client.sentOn", { date: sentDate })}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="block font-mono-tabular text-[10px] font-bold text-[var(--ink-secondary)] uppercase">
                                {t("client.briefReadiness")}
                              </span>
                              <span className="font-mono-tabular text-xl font-extrabold text-[var(--primary)]">
                                {sentMetrics.percentage}%
                              </span>
                            </div>
                          </div>

                          {/* Original Message with Highlights */}
                          <div className="flex flex-col gap-1.5">
                            <h5 className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] uppercase">
                              {t("client.origProjectMsg")}
                            </h5>
                            <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-sm leading-relaxed text-[var(--ink)]">
                              <HighlightedClientMessage
                                text={sentBrief.original}
                                brief={sentBrief}
                                activeQuestionId={null}
                              />
                            </div>
                          </div>

                          {/* Confirmed Scope & Client Answers */}
                          <div className="flex flex-col gap-2">
                            <h5 className="font-mono-tabular text-[11px] font-bold text-[var(--status-confirmed-text)] uppercase">
                              {t("client.confirmedDetails", {
                                count:
                                  sentBrief.confirmed.length +
                                  clarifiedUnclear.length +
                                  answeredMissing.length,
                              })}
                            </h5>
                            {sentBrief.confirmed.length + clarifiedUnclear.length + answeredMissing.length === 0 ? (
                              <p className="text-xs text-[var(--ink-secondary)]">
                                {t("client.noStructuredDetails")}
                              </p>
                            ) : (
                              <ul className="flex flex-col gap-2">
                                {sentBrief.confirmed.map((c) => (
                                  <li
                                    key={c.id}
                                    className="px-3.5 py-2.5 rounded-xl bg-[var(--status-confirmed-bg)]/60 border border-[var(--status-confirmed-border)] text-xs sm:text-sm text-[var(--ink)] flex items-start gap-2"
                                  >
                                    <Check className="w-4 h-4 text-[var(--status-confirmed-text)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>
                                      {c.requirement}{" "}
                                      <span className="text-[var(--ink-secondary)]">
                                        (&ldquo;{c.quote}&rdquo;)
                                      </span>
                                    </span>
                                  </li>
                                ))}
                                {clarifiedUnclear.map((u) => (
                                  <li
                                    key={u.id}
                                    className="px-3.5 py-2.5 rounded-xl bg-[var(--status-confirmed-bg)]/60 border border-[var(--status-confirmed-border)] text-xs sm:text-sm text-[var(--ink)] flex flex-col gap-0.5"
                                  >
                                    <span className="text-[11px] font-bold text-[var(--status-confirmed-text)]">
                                      &ldquo;{u.quote}&rdquo; · {t("client.clientConfirmed")}
                                    </span>
                                    <span className="font-semibold">&ldquo;{u.clarification}&rdquo;</span>
                                  </li>
                                ))}
                                {answeredMissing.map((m) => (
                                  <li
                                    key={m.id}
                                    className="px-3.5 py-2.5 rounded-xl bg-[var(--status-confirmed-bg)]/60 border border-[var(--status-confirmed-border)] text-xs sm:text-sm text-[var(--ink)] flex flex-col gap-0.5"
                                  >
                                    <span className="text-[11px] font-bold text-[var(--status-confirmed-text)]">
                                      {m.category} · {t("client.clientConfirmed")}
                                    </span>
                                    <span className="font-semibold">&ldquo;{m.answer}&rdquo;</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          {/* Open / TBC items still to discuss */}
                          {openUnclear.length + openMissing.length > 0 && (
                            <div className="flex flex-col gap-2">
                              <h5 className="font-mono-tabular text-[11px] font-bold text-[var(--status-unclear-text)] uppercase">
                                {t("client.openToDiscuss", {
                                  name: sentRecord.freelancerName,
                                  count: openUnclear.length + openMissing.length,
                                })}
                              </h5>
                              <ul className="flex flex-wrap gap-2">
                                {openUnclear.map((u) => (
                                  <li
                                    key={u.id}
                                    className="px-3 py-1 rounded-full bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-xs font-semibold text-[var(--status-unclear-text)]"
                                  >
                                    &ldquo;{u.quote}&rdquo;
                                  </li>
                                ))}
                                {openMissing.map((m) => (
                                  <li
                                    key={m.id}
                                    className="px-3 py-1 rounded-full bg-[var(--bg)] border border-[var(--border-soft)] text-xs font-semibold text-[var(--ink-secondary)]"
                                  >
                                    {m.category}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Deliverables Checklist */}
                          {sentBrief.deliverables.length > 0 && (
                            <div className="flex flex-col gap-2">
                              <h5 className="font-mono-tabular text-[11px] font-bold text-[var(--ink-secondary)] uppercase">
                                {t("client.scopeChecklist")}
                              </h5>
                              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {sentBrief.deliverables.map((d, i) => (
                                  <li
                                    key={`${d.label}-${i}`}
                                    className="px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border-soft)] text-xs flex items-center justify-between gap-2"
                                  >
                                    <span className="text-[var(--ink)] font-medium">{d.label}</span>
                                    <span
                                      className={`font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                        d.status === "CONFIRMED"
                                          ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)]"
                                          : "bg-[var(--soft)] text-[var(--ink-secondary)]"
                                      }`}
                                    >
                                      {d.status === "CONFIRMED" ? t("client.confirmed") : "TBC"}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>
            )}

            {/* CHOOSE A FREELANCER STEP (Instant In-Browser Demo — No Login Required) */}
            {(!sentRecord || sentRecord.status === "Declined") && (
              <div className="flex flex-col gap-4 pt-2 border-t border-[var(--border-soft)]">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="font-mono-tabular text-[11px] font-bold text-[var(--primary)] uppercase tracking-wide">
                      {t("client.option2Badge")}
                    </p>
                    <h4 className="text-lg sm:text-xl font-extrabold text-[var(--ink)] mt-0.5">
                      {t("client.chooseFreelancer")}
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-0.5">
                      {t("client.demoSectionSub")}
                    </p>
                  </div>

                  {detectedBriefTypes.length > 0 && (
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--status-confirmed-text)]">
                      {t("client.matchedFor")}{" "}
                      {detectedBriefTypes
                        .map((item) => item.charAt(0).toUpperCase() + item.slice(1))
                        .join(" · ")}
                    </span>
                  )}
                </div>

                <div
                  role="radiogroup"
                  aria-label={t("client.chooseFreelancer")}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  {rankedFreelancers.map(({ freelancer, isGoodMatch }) => {
                    const isSelected = selectedFreelancerId === freelancer.id;
                    return (
                      <motion.button
                        key={freelancer.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => setSelectedFreelancerId(freelancer.id)}
                        className={`p-4 rounded-2xl border text-left flex flex-col gap-2.5 transition-all cursor-pointer ${
                          isSelected
                            ? "bg-[var(--soft)]/55 border-[var(--primary)] ring-2 ring-[var(--primary)]/25"
                            : "bg-[var(--bg)] border-[var(--border-soft)] hover:border-[var(--primary)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm sm:text-base font-extrabold text-[var(--ink)]">
                                {freelancer.name}
                              </span>
                              {isGoodMatch && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-text)] border border-[var(--status-confirmed-border)] text-[11px] font-bold">
                                  {t("client.goodMatch")}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-[var(--primary)] mt-1">
                              {freelancer.skills.join(" · ")}
                            </p>
                          </div>

                          <span
                            aria-hidden="true"
                            className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                              isSelected
                                ? "bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]"
                                : "border-[var(--line)] bg-[var(--surface)]"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[var(--border-soft)] flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                          <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                            <Wallet className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                            <span>
                              {t("client.typicalBudget")} {freelancer.budgetRange}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                            <span>{freelancer.availability}</span>
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-[var(--ink-secondary)] inline-flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
                    {selectedFreelancerId ? (
                      <>
                        {t("client.selectedLabel")}{" "}
                        <strong className="text-[var(--ink)]">
                          {
                            rankedFreelancers.find(
                              (r) => r.freelancer.id === selectedFreelancerId
                            )?.freelancer.name
                          }
                        </strong>
                      </>
                    ) : (
                      <span>{t("client.selectPrompt")}</span>
                    )}
                  </span>

                  <button
                    type="button"
                    disabled={isSending || !selectedFreelancerId}
                    onClick={() => {
                      const picked = rankedFreelancers.find(
                        (r) => r.freelancer.id === selectedFreelancerId
                      )?.freelancer;
                      if (picked) {
                        onSendToFreelancer(picked);
                      }
                    }}
                    className="editorial-btn-primary px-6 py-3 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSending ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{isSending ? t("client.sending") : t("client.sendBrief")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Stored Client Confirmed Answers */}
            {questions.length > 0 && (
              <div className="flex flex-col gap-3">
                <h4 className="text-sm font-bold text-[var(--ink)]">
                  {t("client.yourConfirmedDetails")}
                </h4>
                <ul className="divide-y divide-[var(--border-soft)] border-t border-b border-[var(--border-soft)]">
                  {questions.map((q, idx) => {
                    const isSkipped = !q.confirmed && skippedIds.includes(q.id);
                    return (
                      <li
                        key={q.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                      >
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
                            <span className="font-mono-tabular font-semibold text-[var(--primary)]">
                              0{idx + 1}
                            </span>
                            <span>{q.quote ? `“${q.quote}”` : q.topic}</span>
                            <span aria-hidden="true">·</span>
                            {q.confirmed ? (
                              <span className="font-semibold text-[var(--status-confirmed-text)]">
                                {t("client.clientConfirmed")}
                              </span>
                            ) : (
                              <span className="font-medium text-[var(--ink-secondary)]">
                                {isSkipped ? t("client.skipped") : t("client.notAnswered")}
                              </span>
                            )}
                          </div>
                          {q.confirmed ? (
                            <p className="text-sm font-semibold text-[var(--ink)] leading-relaxed">
                              &ldquo;{q.answer}&rdquo;
                            </p>
                          ) : (
                            <p className="text-xs text-[var(--ink-secondary)]">
                              {t("client.openForDiscussion")}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setCurrentIndex(idx);
                            setFlowStage("questions");
                          }}
                          className="self-start text-xs font-semibold text-[var(--primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {q.confirmed ? t("client.editAnswer") : t("client.answerNow")}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCurrentIndex(0);
                  setFlowStage("questions");
                }}
                className="editorial-btn-ghost px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t("client.reviewQuestions")}</span>
              </button>

              <button
                type="button"
                onClick={onRequestReset}
                className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t("client.startNewBrief")}</span>
              </button>
            </div>

            {/* Client Request History right below the sent brief so new requests visibly append */}
            {clientHistory.length > 0 && (sentRecord || activeCloudBrief) && (
              <div className="pt-2">
                <ClientRequestHistoryPanel
                  items={clientHistory}
                  highlightItemId={
                    sentRecord
                      ? `demo-${sentRecord.id}`
                      : activeCloudBrief
                      ? `live-${activeCloudBrief.shareCode}`
                      : null
                  }
                  onSelectItem={onSelectHistoryItem}
                />
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Post-Send Confirmation Modal showing appended Client Request History + Go to Homepage prompt */}
      <PostSendHistoryModal
        open={Boolean(postSendPromptItemId)}
        latestItem={
          clientHistory.find((entry) => entry.id === postSendPromptItemId) ??
          clientHistory[0] ??
          null
        }
        historyItems={clientHistory}
        onGoHome={() => onGoHome?.()}
        onStay={() => onDismissPostSendPrompt?.()}
        onStartNewRequest={() => (onStartNewRequest ? onStartNewRequest() : onRequestReset())}
        onOpenFreelancerInbox={onOpenFreelancerInbox}
      />
    </div>
  );
}
