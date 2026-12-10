import type { PersistedWorkspaceState } from "../types/brief";

const STORAGE_KEY = "briefready_workspace_v1";

export function loadWorkspaceState(): PersistedWorkspaceState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedWorkspaceState;
    if (!parsed || parsed.version !== 1) return null;
    return {
      version: 1,
      draftInput: typeof parsed.draftInput === "string" ? parsed.draftInput : "",
      replies: Array.isArray(parsed.replies) ? parsed.replies : [],
      brief: parsed.brief ?? null,
      lastErrorBanner: typeof parsed.lastErrorBanner === "string" ? parsed.lastErrorBanner : null,
      sentBriefLocalId:
        typeof parsed.sentBriefLocalId === "string" ? parsed.sentBriefLocalId : null,
    };
  } catch {
    return null;
  }
}

export function saveWorkspaceState(state: PersistedWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota or privacy-mode errors
  }
}

export function clearWorkspaceState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Gracefully ignore storage errors
  }
}
