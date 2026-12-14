import { jsPDF } from "jspdf";
import { detectContradictions } from "./contradictionCheck";
import { calculateReadiness } from "./readiness";
import type { Brief } from "../types/brief";

export interface BrandedPdfBriefOptions {
  brief: Brief;
  projectTitle?: string;
  clientName?: string;
  freelancerName?: string;
  deliveryStatus?: string;
  sentAt?: string;
  acceptedAt?: string;
  freelancerQuestions?: Array<{ text: string; createdAt?: string }>;
}

export interface BrandedPdfExportResult {
  fileName: string;
  docRef: string;
  readinessPercentage: number;
  pageCount: number;
}

// BriefReady exact palette (RGB tuples matching src/index.css)
const PALETTE = {
  bg: [246, 241, 228] as const,          // #F6F1E4
  surface: [251, 249, 244] as const,     // #FBF9F4
  ink: [20, 38, 31] as const,            // #14261F
  inkMuted: [84, 98, 91] as const,       // muted forest ink
  primary: [31, 95, 91] as const,        // #1F5F5B
  onPrimary: [246, 241, 228] as const,   // #F6F1E4
  line: [143, 166, 142] as const,        // #8FA68E
  lineSoft: [212, 219, 208] as const,    // soft sage divider
  soft: [216, 205, 180] as const,        // #D8CDB4
  ok: [46, 125, 107] as const,           // #2E7D6B
  okBg: [232, 243, 239] as const,        // soft jade tint
  okText: [27, 89, 75] as const,         // deep jade text
  warn: [201, 162, 75] as const,         // #C9A24B
  warnBg: [250, 244, 227] as const,      // soft amber tint
  warnText: [122, 92, 24] as const,      // deep amber text
  bad: [181, 83, 60] as const,           // #B5533C
  badBg: [249, 235, 231] as const,       // soft terracotta tint
  badText: [138, 52, 34] as const,       // deep terracotta text
  white: [255, 255, 255] as const,
};

/**
 * Normalizes punctuation and symbols so standard PDF Helvetica renders cleanly
 * without missing-glyph artifacts.
 */
function sanitizePdfText(raw: string): string {
  return (raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/·/g, " | ")
    .replace(/•/g, "-")
    .replace(/…/g, "...")
    .replace(/₹/g, "Rs. ")
    .replace(/€/g, "EUR ")
    .replace(/£/g, "GBP ")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function deriveProjectTitle(brief: Brief, provided?: string): string {
  const cleanProvided = sanitizePdfText(provided ?? "");
  if (cleanProvided) return cleanProvided.slice(0, 72);

  const firstSentence = sanitizePdfText(brief.original)
    .split(/[.!?\n]/)[0]
    ?.trim();
  if (!firstSentence) return "Project Scope Brief";
  return firstSentence.length > 68
    ? `${firstSentence.slice(0, 65).trim()}...`
    : firstSentence;
}

function computeScopeRef(brief: Brief, date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  // Deterministic short fingerprint from the brief content
  const seed = `${brief.original}|${brief.confirmed.length}|${brief.unclear
    .map((u) => u.clarification)
    .join("|")}|${brief.missing.map((mi) => mi.answer).join("|")}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().slice(0, 5).padStart(5, "0");
  return `BR-${y}${m}${d}-${code}`;
}

function formatDateTime(isoOrDate: string | Date): string {
  try {
    const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    if (Number.isNaN(dt.getTime())) return "Not recorded";
    return dt.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "Not recorded";
  }
}

function slugifyFileName(title: string, docRef: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 38);
  return `BriefReady-${slug || "project-brief"}-${docRef}.pdf`;
}

/**
 * Generates and downloads a branded, multi-page, printable PDF Project Brief & Scope Sign-Off
 * completely client-side (zero network / zero AI calls).
 */
export function exportBrandedBriefPdf(
  options: BrandedPdfBriefOptions
): BrandedPdfExportResult {
  const {
    brief,
    projectTitle,
    clientName = "Client",
    freelancerName,
    deliveryStatus,
    sentAt,
    acceptedAt,
    freelancerQuestions = [],
  } = options;

  const generatedAt = new Date();
  const docRef = computeScopeRef(brief, generatedAt);
  const title = deriveProjectTitle(brief, projectTitle);
  const metrics = calculateReadiness(brief);
  const contradictions = detectContradictions(brief);

  const clarifiedUnclear = brief.unclear.filter((u) => u.clarification.trim().length > 0);
  const openUnclear = brief.unclear.filter((u) => u.clarification.trim().length === 0);
  const answeredMissing = brief.missing.filter((m) => m.resolved && m.answer.trim().length > 0);
  const openMissing = brief.missing.filter((m) => !m.resolved || m.answer.trim().length === 0);

  const confirmedTotal =
    brief.confirmed.length + clarifiedUnclear.length + answeredMissing.length;
  const openTbcTotal = openUnclear.length + openMissing.length;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2; // 178mm
  const bottomLimit = pageHeight - 19;

  let y = 0;

  const setFill = (rgb: readonly [number, number, number]) =>
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  const setDraw = (rgb: readonly [number, number, number]) =>
    doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  const setText = (rgb: readonly [number, number, number]) =>
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);

  const drawContinuationHeader = () => {
    setFill(PALETTE.ink);
    doc.rect(0, 0, pageWidth, 12, "F");
    setFill(PALETTE.primary);
    doc.rect(0, 12, pageWidth, 1.2, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    setText(PALETTE.onPrimary);
    doc.text("BRIEFREADY", marginX, 7.6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    setText(PALETTE.soft);
    doc.text(
      sanitizePdfText(`${title}  |  Ref ${docRef}`),
      pageWidth - marginX,
      7.6,
      { align: "right" }
    );
    y = 20;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawContinuationHeader();
    }
  };

  const drawSectionHeading = (num: string, label: string, countText?: string) => {
    ensureSpace(16);
    y += 3;
    doc.setFont("courier", "bold");
    doc.setFontSize(8.5);
    setText(PALETTE.primary);
    doc.text(num, marginX, y);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    setText(PALETTE.ink);
    doc.text(label, marginX + 8.5, y);

    if (countText) {
      doc.setFont("courier", "bold");
      doc.setFontSize(8);
      setText(PALETTE.inkMuted);
      doc.text(countText, pageWidth - marginX, y, { align: "right" });
    }

    y += 2.5;
    setDraw(PALETTE.lineSoft);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5;
  };

  // =========================================================================
  // PAGE 1: BRANDED FOREST-TEAL MASTHEAD
  // =========================================================================
  const headerH = 44;
  setFill(PALETTE.ink);
  doc.rect(0, 0, pageWidth, headerH, "F");

  // Top & bottom teal liquid-glass accent rules
  setFill(PALETTE.ok);
  doc.rect(0, 0, pageWidth, 2, "F");
  setFill(PALETTE.primary);
  doc.rect(0, headerH - 2, pageWidth, 2, "F");

  // Left brand identity & title
  doc.setFont("courier", "bold");
  doc.setFontSize(10);
  setText(PALETTE.onPrimary);
  doc.text("BRIEFREADY", marginX, 11.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  setText(PALETTE.soft);
  doc.text("PROJECT BRIEF & SCOPE SIGN-OFF", marginX + 27, 11.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15.5);
  setText(PALETTE.white);
  const titleLines = doc.splitTextToSize(title, contentWidth - 48) as string[];
  doc.text(titleLines.slice(0, 2), marginX, 21.5);

  doc.setFont("courier", "normal");
  doc.setFontSize(7.8);
  setText(PALETTE.soft);
  doc.text(
    `Ref: ${docRef}   |   Generated: ${formatDateTime(generatedAt)}`,
    marginX,
    headerH - 6.5
  );

  // Right: Readiness % Score Card inside masthead
  const badgeW = 41;
  const badgeH = 30;
  const badgeX = pageWidth - marginX - badgeW;
  const badgeY = 6.5;
  setFill(PALETTE.primary);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 3, 3, "F");
  setDraw(PALETTE.line);
  doc.setLineWidth(0.35);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 3, 3, "S");

  doc.setFont("courier", "bold");
  doc.setFontSize(7);
  setText(PALETTE.soft);
  doc.text("BRIEF READINESS", badgeX + badgeW / 2, badgeY + 6.5, {
    align: "center",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  setText(PALETTE.onPrimary);
  doc.text(`${metrics.percentage}%`, badgeX + badgeW / 2, badgeY + 16.5, {
    align: "center",
  });

  // Mini readiness bar inside card
  const barW = badgeW - 8;
  const barX = badgeX + 4;
  const barY = badgeY + 20;
  setFill(PALETTE.ink);
  doc.roundedRect(barX, barY, barW, 2.6, 1.3, 1.3, "F");
  const fillColor =
    metrics.percentage >= 80
      ? PALETTE.ok
      : metrics.percentage >= 50
      ? PALETTE.warn
      : PALETTE.bad;
  setFill(fillColor);
  const fillW = Math.max(2, (barW * Math.min(100, metrics.percentage)) / 100);
  doc.roundedRect(barX, barY, fillW, 2.6, 1.3, 1.3, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  setText(PALETTE.onPrimary);
  const readinessLabel =
    openTbcTotal === 0
      ? "All scope items defined"
      : `${openTbcTotal} TBC item${openTbcTotal === 1 ? "" : "s"} open`;
  doc.text(readinessLabel, badgeX + badgeW / 2, badgeY + 27, {
    align: "center",
  });

  y = headerH + 6;

  // =========================================================================
  // METADATA SUMMARY STRIP (4 COLUMNS)
  // =========================================================================
  const metaH = 17;
  setFill(PALETTE.bg);
  setDraw(PALETTE.lineSoft);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, metaH, 2.5, 2.5, "FD");

  const metaCols = [
    { label: "CLIENT", value: sanitizePdfText(clientName) || "Client" },
    {
      label: "FREELANCER",
      value: sanitizePdfText(freelancerName ?? "") || "Pending Selection",
    },
    {
      label: "BRIEF STATUS",
      value: sanitizePdfText(deliveryStatus ?? "") || "Ready for Sign-Off",
    },
    {
      label: "SCOPE SUMMARY",
      value: `${confirmedTotal} Confirmed / ${openTbcTotal} Open TBC`,
    },
  ];
  const colW = contentWidth / 4;

  metaCols.forEach((col, idx) => {
    const cx = marginX + idx * colW;
    if (idx > 0) {
      setDraw(PALETTE.lineSoft);
      doc.line(cx, y + 3, cx, y + metaH - 3);
    }
    doc.setFont("courier", "bold");
    doc.setFontSize(6.8);
    setText(PALETTE.inkMuted);
    doc.text(col.label, cx + 3.5, y + 6);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    setText(PALETTE.ink);
    const valLines = doc.splitTextToSize(col.value, colW - 6) as string[];
    doc.text(valLines[0] ?? col.value, cx + 3.5, y + 12.2);
  });

  y += metaH + 6;

  // =========================================================================
  // SECTION 01: ORIGINAL CLIENT REQUEST (VERBATIM EVIDENCE)
  // =========================================================================
  drawSectionHeading("01", "Original Client Request (Verbatim Source)");

  const cleanOriginal = sanitizePdfText(brief.original) || "(No message recorded)";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const origLines = doc.splitTextToSize(`"${cleanOriginal}"`, contentWidth - 10) as string[];
  const origBoxH = Math.max(14, origLines.length * 4.7 + 9);

  ensureSpace(origBoxH + 4);
  setFill(PALETTE.surface);
  setDraw(PALETTE.line);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, origBoxH, 2.5, 2.5, "FD");

  // Subtle left quote accent bar inside box
  setFill(PALETTE.primary);
  doc.rect(marginX, y + 2, 1.4, origBoxH - 4, "F");

  setText(PALETTE.ink);
  doc.text(origLines, marginX + 5.5, y + 6.5);
  y += origBoxH + 4;

  // =========================================================================
  // SECTION 02: CONFIRMED REQUIREMENTS & VERBATIM QUOTES
  // =========================================================================
  drawSectionHeading(
    "02",
    "Confirmed Requirements & Client Clarifications",
    `${confirmedTotal} CONFIRMED`
  );

  interface ConfirmedRow {
    badge: string;
    title: string;
    quoteOrDetail: string;
  }

  const confirmedRows: ConfirmedRow[] = [
    ...brief.confirmed.map((c) => ({
      badge: "VERBATIM",
      title: sanitizePdfText(c.requirement),
      quoteOrDetail: `Client quote: "${sanitizePdfText(c.quote)}"`,
    })),
    ...clarifiedUnclear.map((u) => ({
      badge: "CLARIFIED",
      title: `Clarified "${sanitizePdfText(u.quote)}" -> ${sanitizePdfText(u.clarification)}`,
      quoteOrDetail: `Original phrase: "${sanitizePdfText(u.quote)}" (Client confirmed)`,
    })),
    ...answeredMissing.map((m) => ({
      badge: "CONFIRMED",
      title: `${sanitizePdfText(m.category)}: ${sanitizePdfText(m.answer)}`,
      quoteOrDetail: `Answered prompt: ${sanitizePdfText(m.prompt)}`,
    })),
  ];

  if (confirmedRows.length === 0) {
    ensureSpace(12);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    setText(PALETTE.inkMuted);
    doc.text(
      "No structured requirements have been confirmed yet. Review the TBC warnings below before starting work.",
      marginX,
      y + 4
    );
    y += 10;
  } else {
    for (const row of confirmedRows) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.2);
      const tLines = doc.splitTextToSize(row.title, contentWidth - 28) as string[];
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.2);
      const qLines = doc.splitTextToSize(row.quoteOrDetail, contentWidth - 28) as string[];

      const cardH = Math.max(12, tLines.length * 4.4 + qLines.length * 3.9 + 6);
      ensureSpace(cardH + 2.5);

      setFill(PALETTE.okBg);
      setDraw(PALETTE.ok);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, y, contentWidth, cardH, 2, 2, "FD");

      // Status pill
      setFill(PALETTE.ok);
      doc.roundedRect(marginX + 3, y + 3, 19.5, 5, 1.5, 1.5, "F");
      doc.setFont("courier", "bold");
      doc.setFontSize(6.5);
      setText(PALETTE.onPrimary);
      doc.text(row.badge, marginX + 12.75, y + 6.4, { align: "center" });

      // Title + verbatim quote
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.2);
      setText(PALETTE.ink);
      doc.text(tLines, marginX + 25.5, y + 6.4);

      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.2);
      setText(PALETTE.okText);
      doc.text(qLines, marginX + 25.5, y + 6.4 + tLines.length * 4.4 + 0.5);

      y += cardH + 2.5;
    }
  }

  // =========================================================================
  // SECTION 03: REMAINING TBC & SCOPE RISK WARNINGS
  // =========================================================================
  const totalWarnings = openUnclear.length + openMissing.length + contradictions.length;
  drawSectionHeading(
    "03",
    "Remaining TBC & Scope Risk Warnings",
    totalWarnings === 0 ? "0 OPEN" : `${totalWarnings} WARNING${totalWarnings === 1 ? "" : "S"}`
  );

  if (totalWarnings === 0) {
    ensureSpace(13);
    setFill(PALETTE.okBg);
    setDraw(PALETTE.ok);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentWidth, 11, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    setText(PALETTE.okText);
    doc.text(
      "Zero open TBC warnings. All detected vague terms and baseline scope checks have been clarified.",
      marginX + 4,
      y + 6.8
    );
    y += 14;
  } else {
    // Contradiction warnings (highest severity)
    for (const contra of contradictions) {
      const heading = sanitizePdfText(contra.title);
      const detail = sanitizePdfText(contra.detail);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      const hLines = doc.splitTextToSize(heading, contentWidth - 28) as string[];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      const dLines = doc.splitTextToSize(detail, contentWidth - 28) as string[];
      const cardH = Math.max(12, hLines.length * 4.3 + dLines.length * 3.9 + 6);

      ensureSpace(cardH + 2.5);
      setFill(PALETTE.badBg);
      setDraw(PALETTE.bad);
      doc.setLineWidth(0.3);
      doc.roundedRect(marginX, y, contentWidth, cardH, 2, 2, "FD");

      setFill(PALETTE.bad);
      doc.roundedRect(marginX + 3, y + 3, 19.5, 5, 1.5, 1.5, "F");
      doc.setFont("courier", "bold");
      doc.setFontSize(6.5);
      setText(PALETTE.onPrimary);
      doc.text("CONFLICT", marginX + 12.75, y + 6.4, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      setText(PALETTE.badText);
      doc.text(hLines, marginX + 25.5, y + 6.4);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      setText(PALETTE.ink);
      doc.text(dLines, marginX + 25.5, y + 6.4 + hLines.length * 4.3 + 0.5);

      y += cardH + 2.5;
    }

    // Open vague phrases
    for (const u of openUnclear) {
      const heading = `Vague phrase: "${sanitizePdfText(u.quote)}"`;
      const detail = `Risk: ${sanitizePdfText(u.risk || u.reason)}`;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      const hLines = doc.splitTextToSize(heading, contentWidth - 28) as string[];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      const dLines = doc.splitTextToSize(detail, contentWidth - 28) as string[];
      const cardH = Math.max(12, hLines.length * 4.3 + dLines.length * 3.9 + 6);

      ensureSpace(cardH + 2.5);
      setFill(PALETTE.warnBg);
      setDraw(PALETTE.warn);
      doc.setLineWidth(0.28);
      doc.roundedRect(marginX, y, contentWidth, cardH, 2, 2, "FD");

      setFill(PALETTE.warn);
      doc.roundedRect(marginX + 3, y + 3, 19.5, 5, 1.5, 1.5, "F");
      doc.setFont("courier", "bold");
      doc.setFontSize(6.5);
      setText(PALETTE.ink);
      doc.text("UNCLEAR", marginX + 12.75, y + 6.4, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      setText(PALETTE.warnText);
      doc.text(hLines, marginX + 25.5, y + 6.4);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      setText(PALETTE.ink);
      doc.text(dLines, marginX + 25.5, y + 6.4 + hLines.length * 4.3 + 0.5);

      y += cardH + 2.5;
    }

    // Open missing TBC categories
    for (const m of openMissing) {
      const heading = `Missing detail: ${sanitizePdfText(m.category)}`;
      const detail = `Pending answer: ${sanitizePdfText(m.prompt)}`;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      const hLines = doc.splitTextToSize(heading, contentWidth - 28) as string[];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      const dLines = doc.splitTextToSize(detail, contentWidth - 28) as string[];
      const cardH = Math.max(12, hLines.length * 4.3 + dLines.length * 3.9 + 6);

      ensureSpace(cardH + 2.5);
      setFill(PALETTE.badBg);
      setDraw(PALETTE.bad);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, y, contentWidth, cardH, 2, 2, "FD");

      setFill(PALETTE.bad);
      doc.roundedRect(marginX + 3, y + 3, 19.5, 5, 1.5, 1.5, "F");
      doc.setFont("courier", "bold");
      doc.setFontSize(6.5);
      setText(PALETTE.onPrimary);
      doc.text("TBC OPEN", marginX + 12.75, y + 6.4, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      setText(PALETTE.badText);
      doc.text(hLines, marginX + 25.5, y + 6.4);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      setText(PALETTE.ink);
      doc.text(dLines, marginX + 25.5, y + 6.4 + hLines.length * 4.3 + 0.5);

      y += cardH + 2.5;
    }
  }

  // =========================================================================
  // SECTION 04: DELIVERABLES CHECKLIST
  // =========================================================================
  const confirmedDeliverables = brief.deliverables.filter(
    (d) => d.status === "CONFIRMED"
  ).length;
  drawSectionHeading(
    "04",
    "Deliverables Checklist",
    `${confirmedDeliverables}/${brief.deliverables.length} CONFIRMED`
  );

  if (brief.deliverables.length === 0) {
    ensureSpace(10);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    setText(PALETTE.inkMuted);
    doc.text("No deliverables listed yet.", marginX, y + 4);
    y += 10;
  } else {
    // Table header bar
    ensureSpace(12);
    setFill(PALETTE.bg);
    setDraw(PALETTE.lineSoft);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentWidth, 7.5, "FD");

    doc.setFont("courier", "bold");
    doc.setFontSize(7.4);
    setText(PALETTE.inkMuted);
    doc.text("CHK", marginX + 3.5, y + 5);
    doc.text("DELIVERABLE / CHECKPOINT", marginX + 14, y + 5);
    doc.text("STATUS", pageWidth - marginX - 3.5, y + 5, { align: "right" });
    y += 7.5;

    brief.deliverables.forEach((d, idx) => {
      const label = sanitizePdfText(d.label);
      const isConfirmed = d.status === "CONFIRMED";
      doc.setFont("helvetica", isConfirmed ? "bold" : "normal");
      doc.setFontSize(8.8);
      const lines = doc.splitTextToSize(label, contentWidth - 46) as string[];
      const rowH = Math.max(8.5, lines.length * 4.3 + 4);

      ensureSpace(rowH);

      setFill(idx % 2 === 0 ? PALETTE.white : PALETTE.surface);
      setDraw(PALETTE.lineSoft);
      doc.setLineWidth(0.2);
      doc.rect(marginX, y, contentWidth, rowH, "FD");

      // Checkbox square
      const boxY = y + rowH / 2 - 2;
      setDraw(isConfirmed ? PALETTE.ok : PALETTE.line);
      doc.setLineWidth(0.35);
      if (d.done) {
        setFill(PALETTE.ok);
        doc.roundedRect(marginX + 4, boxY, 4, 4, 0.7, 0.7, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        setText(PALETTE.white);
        doc.text("x", marginX + 6, boxY + 3, { align: "center" });
      } else {
        doc.roundedRect(marginX + 4, boxY, 4, 4, 0.7, 0.7, "S");
      }

      // Label
      doc.setFont("helvetica", isConfirmed ? "bold" : "normal");
      doc.setFontSize(8.8);
      setText(PALETTE.ink);
      doc.text(lines, marginX + 14, y + 5.2);

      // Right-aligned status badge
      const statusLabel = isConfirmed ? "CONFIRMED" : "TBC CHECKPOINT";
      const pillW = isConfirmed ? 22 : 28;
      const pillX = pageWidth - marginX - pillW - 3;
      const pillY = y + rowH / 2 - 2.4;
      setFill(isConfirmed ? PALETTE.okBg : PALETTE.warnBg);
      setDraw(isConfirmed ? PALETTE.ok : PALETTE.warn);
      doc.setLineWidth(0.2);
      doc.roundedRect(pillX, pillY, pillW, 4.8, 1.4, 1.4, "FD");

      doc.setFont("courier", "bold");
      doc.setFontSize(6.4);
      setText(isConfirmed ? PALETTE.okText : PALETTE.warnText);
      doc.text(statusLabel, pillX + pillW / 2, pillY + 3.3, { align: "center" });

      y += rowH;
    });

    y += 4;
  }

  // Optional Freelancer Follow-up Questions (if present)
  if (freelancerQuestions.length > 0) {
    drawSectionHeading(
      "05",
      "Freelancer Follow-Up Questions",
      `${freelancerQuestions.length} LOGGED`
    );
    for (const fq of freelancerQuestions) {
      const qText = `"${sanitizePdfText(fq.text)}"`;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.8);
      const qLines = doc.splitTextToSize(qText, contentWidth - 10) as string[];
      const boxH = Math.max(9.5, qLines.length * 4.3 + 4.5);
      ensureSpace(boxH + 2);
      setFill(PALETTE.surface);
      setDraw(PALETTE.lineSoft);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, y, contentWidth, boxH, 2, 2, "FD");
      setText(PALETTE.ink);
      doc.text(qLines, marginX + 4.5, y + 5.6);
      y += boxH + 2;
    }
  }

  // =========================================================================
  // FINAL SECTION: TIMESTAMPED CLIENT & FREELANCER SCOPE SIGN-OFF BLOCK
  // =========================================================================
  const signOffNum = freelancerQuestions.length > 0 ? "06" : "05";
  // Keep heading + agreement + signature cards intact on one page
  ensureSpace(64);
  drawSectionHeading(signOffNum, "Timestamped Scope Sign-Off & Agreement", docRef);

  const agreementText =
    "Both parties confirm that the Confirmed Requirements, Verbatim Client Quotes, and Deliverables Checklist in this brief define the agreed version-1 project scope. Any item marked TBC or requested after sign-off requires a written scope addendum before execution.";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.3);
  setText(PALETTE.inkMuted);
  const agreeLines = doc.splitTextToSize(agreementText, contentWidth) as string[];
  doc.text(agreeLines, marginX, y + 1);
  y += agreeLines.length * 3.9 + 4;

  const signBoxGap = 6;
  const signBoxW = (contentWidth - signBoxGap) / 2;
  const signBoxH = 39;

  const clientTimestamp = sentAt
    ? `Confirmed & sent: ${formatDateTime(sentAt)}`
    : `Prepared: ${formatDateTime(generatedAt)}`;
  const freelancerAccepted =
    deliveryStatus === "Accepted" || deliveryStatus === "Completed";
  const freelancerTimestamp =
    freelancerAccepted && acceptedAt
      ? `Accepted: ${formatDateTime(acceptedAt)}`
      : freelancerAccepted
      ? `Accepted: ${formatDateTime(generatedAt)}`
      : "Pending acceptance & signature";

  const parties = [
    {
      role: "CLIENT SIGN-OFF",
      name: sanitizePdfText(clientName) || "Client",
      status: sentAt ? "BRIEF CONFIRMED" : "AWAITING SIGN-OFF",
      statusOk: Boolean(sentAt),
      timestamp: clientTimestamp,
    },
    {
      role: "FREELANCER SIGN-OFF",
      name: sanitizePdfText(freelancerName ?? "") || "Assigned Freelancer",
      status: freelancerAccepted ? "SCOPE ACCEPTED" : "AWAITING SIGN-OFF",
      statusOk: freelancerAccepted,
      timestamp: freelancerTimestamp,
    },
  ];

  parties.forEach((party, idx) => {
    const bx = marginX + idx * (signBoxW + signBoxGap);
    setFill(PALETTE.surface);
    setDraw(PALETTE.line);
    doc.setLineWidth(0.35);
    doc.roundedRect(bx, y, signBoxW, signBoxH, 2.5, 2.5, "FD");

    // Role label + status pill
    doc.setFont("courier", "bold");
    doc.setFontSize(7.2);
    setText(PALETTE.primary);
    doc.text(party.role, bx + 4, y + 6.5);

    const pillW = 28;
    const pillX = bx + signBoxW - pillW - 3.5;
    setFill(party.statusOk ? PALETTE.okBg : PALETTE.bg);
    setDraw(party.statusOk ? PALETTE.ok : PALETTE.lineSoft);
    doc.setLineWidth(0.2);
    doc.roundedRect(pillX, y + 3.2, pillW, 4.6, 1.3, 1.3, "FD");
    doc.setFont("courier", "bold");
    doc.setFontSize(5.8);
    setText(party.statusOk ? PALETTE.okText : PALETTE.inkMuted);
    doc.text(party.status, pillX + pillW / 2, y + 6.3, { align: "center" });

    // Printed Name
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setText(PALETTE.ink);
    doc.text(party.name, bx + 4, y + 14.5);

    // Signature line
    setDraw(PALETTE.line);
    doc.setLineWidth(0.3);
    doc.line(bx + 4, y + 26.5, bx + signBoxW - 4, y + 26.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    setText(PALETTE.inkMuted);
    doc.text("Signature / Digital Approval", bx + 4, y + 30.2);

    // Timestamp line
    doc.setFont("courier", "normal");
    doc.setFontSize(7.2);
    setText(party.statusOk ? PALETTE.okText : PALETTE.inkMuted);
    doc.text(party.timestamp, bx + 4, y + 35.5);
  });

  y += signBoxH + 4;

  // =========================================================================
  // RUNNING FOOTER ON EVERY PAGE
  // =========================================================================
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    const footerY = pageHeight - 10;
    setDraw(PALETTE.lineSoft);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 3.5, pageWidth - marginX, footerY - 3.5);

    doc.setFont("courier", "normal");
    doc.setFontSize(7.2);
    setText(PALETTE.inkMuted);
    doc.text(
      `BriefReady Branded Scope Sign-Off  |  Ref ${docRef}  |  Readiness ${metrics.percentage}%`,
      marginX,
      footerY
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, footerY, {
      align: "right",
    });
  }

  const fileName = slugifyFileName(title, docRef);
  doc.save(fileName);

  return {
    fileName,
    docRef,
    readinessPercentage: metrics.percentage,
    pageCount,
  };
}
