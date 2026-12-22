"use client";

import { apiFetch } from "@/lib/api";
import {
  exportBookMetaMap,
  getFoldersSnapshot,
  getReadingStatsSnapshot,
  hydrateWorkspaceStoresFromCloud,
  subscribeFolders,
  subscribeLibrary,
  subscribeReadingStats,
} from "@/lib/localBookStore";
import {
  getWordGameStatsSnapshot,
  subscribeWordGameStats,
} from "@/components/dashboard/WordFlashGameInline";
import {
  WORKSPACE_STORAGE_KEY,
  getWorkspacePrefsSnapshot,
  subscribeWorkspacePrefs,
} from "@/lib/workspaceModeStore";

interface WorkspaceApiResponse {
  readingStatsJson: string;
  foldersJson: string;
  bookMetaJson: string;
  wordGameJson: string;
  preferencesJson: string;
  updatedAtUtc: string | null;
}

let isHydratingFromCloud = false;

export async function fetchAndHydrateWorkspaceFromDb(): Promise<void> {
  if (typeof window === "undefined") return;
  const data = await apiFetch<WorkspaceApiResponse>("/api/workspace");
  isHydratingFromCloud = true;
  try {
    hydrateWorkspaceStoresFromCloud({
      readingStatsJson: data.readingStatsJson,
      foldersJson: data.foldersJson,
      bookMetaJson: data.bookMetaJson,
    });

    if (data.wordGameJson && data.wordGameJson !== "{}") {
      window.localStorage.setItem("sankalp-word-game-v1", data.wordGameJson);
      window.dispatchEvent(new Event("sankalp-word-game-change"));
    }

    if (data.preferencesJson && data.preferencesJson !== "{}") {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, data.preferencesJson);
      window.dispatchEvent(new CustomEvent("sankalp-workspace-mode-change"));
    }
  } finally {
    isHydratingFromCloud = false;
  }
}

export function startWorkspaceAutoSync(): () => void {
  if (typeof window === "undefined") return () => {};

  let timer: number | null = null;
  let lastSavedPayload = "";

  const pushSnapshot = async () => {
    if (isHydratingFromCloud) return;
    const payload = {
      readingStatsJson: JSON.stringify(getReadingStatsSnapshot()),
      foldersJson: JSON.stringify(getFoldersSnapshot()),
      bookMetaJson: JSON.stringify(exportBookMetaMap()),
      wordGameJson: JSON.stringify(getWordGameStatsSnapshot()),
      preferencesJson: JSON.stringify(getWorkspacePrefsSnapshot()),
    };
    const serialized = JSON.stringify(payload);
    if (serialized === lastSavedPayload) return;

    try {
      await apiFetch("/api/workspace", {
        method: "PUT",
        body: serialized,
      });
      lastSavedPayload = serialized;
    } catch {
      // Retry on next change
    }
  };

  const scheduleSync = () => {
    if (isHydratingFromCloud) return;
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      void pushSnapshot();
    }, 700);
  };

  const unsubs = [
    subscribeLibrary(scheduleSync),
    subscribeFolders(scheduleSync),
    subscribeReadingStats(scheduleSync),
    subscribeWordGameStats(scheduleSync),
    subscribeWorkspacePrefs(scheduleSync),
  ];

  return () => {
    if (timer !== null) window.clearTimeout(timer);
    unsubs.forEach((fn) => fn());
  };
}
