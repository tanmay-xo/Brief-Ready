import type {
  Brief,
  Confirmed,
  Deliverable,
  Missing,
  Question,
  RawAnalysisResponse,
  Unclear,
} from "../types/brief";
import { inferOptionChipsForMissing, inferOptionChipsForUnclear } from "./optionChips";
import { createId } from "./presets";
import { normalizeForQuoteMatch, verifyQuote } from "./quoteVerify";

/**
 * Hydrates raw AI JSON into a full Brief and runs deterministic
 * quote verification against the evidence text.
 */
export function buildBriefFromAnalysis(
  original: string,
  evidenceText: string,
  raw: RawAnalysisResponse
): Brief {
  const confirmed: Confirmed[] = (raw.confirmed ?? []).map((item, idx) => ({
    id: item.id || createId(`conf-${idx + 1}`),
    requirement: (item.requirement ?? "").trim(),
    quote: item.quote ?? "",
    verified: verifyQuote(evidenceText, item.quote ?? ""),
  }));

  const unclear: Unclear[] = (raw.unclear ?? []).map((item, idx) => {
    const quote = item.quote ?? "";
    const reason = (item.reason ?? "").trim();
    const rawChips = Array.isArray(item.optionChips)
      ? item.optionChips.map((c) => String(c).trim()).filter(Boolean).slice(0, 4)
      : [];
    return {
      id: item.id || createId(`unc-${idx + 1}`),
      quote,
      reason,
      risk: (item.risk ?? "").trim(),
      clarification: "",
      optionChips: rawChips.length > 0 ? rawChips : inferOptionChipsForUnclear(quote, reason),
      verified: verifyQuote(evidenceText, quote),
    };
  });

  const missing: Missing[] = (raw.missing ?? []).map((item, idx) => {
    const category = (item.category ?? "").trim();
    const rawChips = Array.isArray(item.optionChips)
      ? item.optionChips.map((c) => String(c).trim()).filter(Boolean).slice(0, 4)
      : [];
    return {
      id: item.id || createId(`miss-${idx + 1}`),
      category,
      prompt: (item.prompt ?? "").trim(),
      answer: "",
      resolved: false,
      optionChips: rawChips.length > 0 ? rawChips : inferOptionChipsForMissing(category),
    };
  });

  const deliverables: Deliverable[] = (raw.deliverables ?? []).map((item, idx) => ({
    id: item.id || createId(`del-${idx + 1}`),
    label: (item.label ?? "").trim(),
    status: item.status === "CONFIRMED" ? "CONFIRMED" : "TBC_CHECKPOINT",
    done: false,
  }));

  const questions: Question[] = (raw.questions ?? []).map((item, idx) => ({
    id: item.id || createId(`q-${idx + 1}`),
    text: (item.text ?? "").trim(),
  }));

  return {
    original,
    confirmed,
    unclear,
    missing,
    deliverables,
    questions,
    mode: "ai",
  };
}

function normalizeCategoryKey(category: string): string {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Merges updated AI analysis (after a client reply) into the existing brief
 * while preserving the untouched original request, manual edits, and resolved answers.
 * Matches existing items by normalized quote or category.
 */
export function mergeBriefWithReply(
  existing: Brief,
  evidenceText: string,
  raw: RawAnalysisResponse
): Brief {
  const next = buildBriefFromAnalysis(existing.original, evidenceText, raw);

  // Preserve manual requirement edits on Confirmed items matched by normalized quote
  const existingConfirmedByQuote = new Map<string, Confirmed>();
  for (const c of existing.confirmed) {
    existingConfirmedByQuote.set(normalizeForQuoteMatch(c.quote), c);
  }

  const mergedConfirmed: Confirmed[] = next.confirmed.map((item) => {
    const prev = existingConfirmedByQuote.get(normalizeForQuoteMatch(item.quote));
    if (prev) {
      return {
        ...item,
        id: prev.id,
        requirement: prev.requirement,
      };
    }
    return item;
  });

  // Also preserve any manually added confirmed items whose quote is not in next
  const nextConfirmedQuotes = new Set(
    mergedConfirmed.map((c) => normalizeForQuoteMatch(c.quote))
  );
  for (const prev of existing.confirmed) {
    const qKey = normalizeForQuoteMatch(prev.quote);
    if (!nextConfirmedQuotes.has(qKey)) {
      mergedConfirmed.push({
        ...prev,
        verified: verifyQuote(evidenceText, prev.quote),
      });
    }
  }

  // Preserve manual clarifications on Unclear items matched by normalized quote
  const existingUnclearByQuote = new Map<string, Unclear>();
  for (const u of existing.unclear) {
    existingUnclearByQuote.set(normalizeForQuoteMatch(u.quote), u);
  }

  const mergedUnclear: Unclear[] = next.unclear.map((item) => {
    const prev = existingUnclearByQuote.get(normalizeForQuoteMatch(item.quote));
    if (prev) {
      return {
        ...item,
        id: prev.id,
        clarification: prev.clarification,
      };
    }
    return item;
  });

  // Preserve any Unclear item where user already filled a clarification even if reply clarified it
  const nextUnclearQuotes = new Set(
    mergedUnclear.map((u) => normalizeForQuoteMatch(u.quote))
  );
  for (const prev of existing.unclear) {
    const qKey = normalizeForQuoteMatch(prev.quote);
    if (prev.clarification.trim() && !nextUnclearQuotes.has(qKey)) {
      mergedUnclear.push({
        ...prev,
        verified: verifyQuote(evidenceText, prev.quote),
      });
    }
  }

  // Preserve resolved Missing answers matched by category
  const existingMissingByCat = new Map<string, Missing>();
  for (const m of existing.missing) {
    existingMissingByCat.set(normalizeCategoryKey(m.category), m);
  }

  const mergedMissing: Missing[] = next.missing.map((item) => {
    const prev = existingMissingByCat.get(normalizeCategoryKey(item.category));
    if (prev && (prev.resolved || prev.answer.trim().length > 0)) {
      return {
        ...item,
        id: prev.id,
        answer: prev.answer,
        resolved: prev.resolved,
      };
    }
    return item;
  });

  // Keep manually resolved Missing items even if AI dropped them from Missing
  const nextMissingCats = new Set(
    mergedMissing.map((m) => normalizeCategoryKey(m.category))
  );
  for (const prev of existing.missing) {
    const catKey = normalizeCategoryKey(prev.category);
    if (prev.resolved && !nextMissingCats.has(catKey)) {
      mergedMissing.push(prev);
    }
  }

  // Merge deliverables without dropping user's existing items, edits, or done flags
  const existingDeliverableLabels = new Set(
    existing.deliverables.map((d) => normalizeCategoryKey(d.label))
  );
  const mergedDeliverables: Deliverable[] = [...existing.deliverables];
  for (const d of next.deliverables) {
    if (!existingDeliverableLabels.has(normalizeCategoryKey(d.label))) {
      mergedDeliverables.push(d);
    }
  }

  // For questions: keep newly prioritized questions while preserving any existing ones if manual mode
  const mergedQuestions: Question[] =
    next.questions.length > 0 ? next.questions : existing.questions;

  return {
    original: existing.original,
    confirmed: mergedConfirmed,
    unclear: mergedUnclear,
    missing: mergedMissing,
    deliverables: mergedDeliverables,
    questions: mergedQuestions,
    mode: "ai",
  };
}
