import { analyzeBriefLocally } from "./ruleDetector";
import { calculateReadiness } from "./readiness";
import type { Brief } from "../types/brief";

const CLIENT_HISTORY_STORAGE_KEY = "briefready_client_request_history_v1";

export interface ClientRequestHistoryItem {
  id: string;
  title: string;
  originalRequest: string;
  sentToName: string;
  mode: "demo" | "live";
  shareCode?: string;
  localBriefId?: string;
  status: string;
  readinessPercent: number;
  confirmedCount: number;
  sentAt: string;
  brief: Brief;
}

function buildSeedClientHistory(): ClientRequestHistoryItem[] {
  const sampleMsg =
    "Build a 4-page dental clinic website with online appointment booking, WhatsApp inquiry button, and doctor profiles. Budget is Rs 35,000 fixed and target launch is in 3 weeks.";
  const brief = analyzeBriefLocally(sampleMsg);
  const scored = calculateReadiness(brief);
  const threeDaysAgo = new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString();

  return [
    {
      id: "seed-client-history-dental",
      title: "Dental Clinic Appointment Website",
      originalRequest: sampleMsg,
      sentToName: "Riya Sharma",
      mode: "demo",
      localBriefId: "seed-demo-dental-2",
      status: "Accepted",
      readinessPercent: Math.max(scored.percentage, 88),
      confirmedCount: brief.confirmed.length,
      sentAt: threeDaysAgo,
      brief,
    },
  ];
}

export function loadClientRequestHistory(): ClientRequestHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(CLIENT_HISTORY_STORAGE_KEY);
    if (raw === null) {
      const seeded = buildSeedClientHistory();
      saveClientRequestHistory(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ClientRequestHistoryItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as ClientRequestHistoryItem).id === "string" &&
        typeof (item as ClientRequestHistoryItem).originalRequest === "string" &&
        Boolean((item as ClientRequestHistoryItem).brief)
    );
  } catch {
    return [];
  }
}

export function saveClientRequestHistory(items: ClientRequestHistoryItem[]): void {
  try {
    window.localStorage.setItem(
      CLIENT_HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, 30))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function appendClientRequestHistory(params: {
  id: string;
  title: string;
  sentToName: string;
  mode: "demo" | "live";
  shareCode?: string;
  localBriefId?: string;
  status: string;
  brief: Brief;
  sentAt?: string;
}): { item: ClientRequestHistoryItem; all: ClientRequestHistoryItem[] } {
  const existing = loadClientRequestHistory();
  const scored = calculateReadiness(params.brief);

  const item: ClientRequestHistoryItem = {
    id: params.id,
    title: params.title,
    originalRequest: params.brief.original,
    sentToName: params.sentToName,
    mode: params.mode,
    shareCode: params.shareCode,
    localBriefId: params.localBriefId,
    status: params.status,
    readinessPercent: scored.percentage,
    confirmedCount:
      params.brief.confirmed.length +
      params.brief.unclear.filter((u) => u.clarification.trim().length > 0).length +
      params.brief.missing.filter((m) => m.resolved && m.answer.trim().length > 0).length,
    sentAt: params.sentAt ?? new Date().toISOString(),
    brief: JSON.parse(JSON.stringify(params.brief)) as Brief,
  };

  // Remove any duplicate matching the same id/shareCode/localBriefId, then prepend the newly appended item
  const deduped = existing.filter(
    (entry) =>
      entry.id !== item.id &&
      (!item.localBriefId || entry.localBriefId !== item.localBriefId) &&
      (!item.shareCode || entry.shareCode !== item.shareCode)
  );

  const all = [item, ...deduped];
  saveClientRequestHistory(all);
  return { item, all };
}

export function syncClientHistoryStatusByLocalId(
  localBriefId: string,
  status: string
): ClientRequestHistoryItem[] {
  const existing = loadClientRequestHistory();
  let changed = false;
  const updated = existing.map((entry) => {
    if (entry.localBriefId === localBriefId && entry.status !== status) {
      changed = true;
      return { ...entry, status };
    }
    return entry;
  });
  if (changed) {
    saveClientRequestHistory(updated);
  }
  return updated;
}
