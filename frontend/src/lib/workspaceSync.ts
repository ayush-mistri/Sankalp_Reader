"use client";

import { apiFetch } from "@/lib/api";
import {
  clearAllLocalUserData,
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
  hydrateWordGameStatsFromCloud,
  resetWordGameStats,
  subscribeWordGameStats,
} from "@/components/dashboard/WordFlashGameInline";
import {
  getUiTypographySnapshot,
  setUiTypography,
  subscribeUiTypography,
  type UiFontStyle,
} from "@/components/DisplayFontControl";
import {
  getUiModeSnapshot,
  setUiMode,
  subscribeUiMode,
  type UiMode,
} from "@/components/UiModeToggle";
import {
  getWorkspacePrefsSnapshot,
  hydrateWorkspacePrefsFromCloud,
  resetWorkspacePrefs,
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

export interface ReaderDisplayPrefs {
  readerFontSize?: number;
  speechRate?: number;
  speechAutoTurn?: boolean;
  speechVoiceURI?: string;
}

const READER_PREFS_EVENT = "sankalp-reader-prefs-change";
let inMemoryReaderPrefs: ReaderDisplayPrefs = {};
let isHydratingFromCloud = false;

export function getReaderDisplayPrefs(): ReaderDisplayPrefs {
  return inMemoryReaderPrefs;
}

export function setReaderDisplayPrefs(next: Partial<ReaderDisplayPrefs>): void {
  inMemoryReaderPrefs = { ...inMemoryReaderPrefs, ...next };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(READER_PREFS_EVENT));
  }
}

export function resetAllWorkspaceStores(): void {
  clearAllLocalUserData();
  resetWorkspacePrefs();
  resetWordGameStats();
  inMemoryReaderPrefs = {};
}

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

    hydrateWordGameStatsFromCloud(data.wordGameJson);

    if (data.preferencesJson && data.preferencesJson !== "{}") {
      hydrateWorkspacePrefsFromCloud(data.preferencesJson);

      try {
        const parsed = JSON.parse(data.preferencesJson) as {
          uiFont?: UiFontStyle;
          uiMode?: UiMode;
          readerFontSize?: number;
          speechRate?: number;
          speechAutoTurn?: boolean;
        };
        if (parsed.uiFont) {
          setUiTypography({ font: parsed.uiFont });
        }
        if (parsed.uiMode === "light" || parsed.uiMode === "dark") {
          setUiMode(parsed.uiMode);
        }
        inMemoryReaderPrefs = {
          readerFontSize:
            typeof parsed.readerFontSize === "number" &&
            parsed.readerFontSize >= 12 &&
            parsed.readerFontSize <= 26
              ? parsed.readerFontSize
              : undefined,
          speechRate:
            typeof parsed.speechRate === "number" &&
            parsed.speechRate >= 0.5 &&
            parsed.speechRate <= 2
              ? parsed.speechRate
              : undefined,
          speechAutoTurn:
            typeof parsed.speechAutoTurn === "boolean"
              ? parsed.speechAutoTurn
              : undefined,
        };
      } catch {
        // Ignore malformed preferences JSON
      }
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
    const combinedPreferences = {
      ...getWorkspacePrefsSnapshot(),
      uiFont: getUiTypographySnapshot().font,
      uiMode: getUiModeSnapshot(),
      readerFontSize: inMemoryReaderPrefs.readerFontSize,
      speechRate: inMemoryReaderPrefs.speechRate,
      speechAutoTurn: inMemoryReaderPrefs.speechAutoTurn,
    };
    const payload = {
      readingStatsJson: JSON.stringify(getReadingStatsSnapshot()),
      foldersJson: JSON.stringify(getFoldersSnapshot()),
      bookMetaJson: JSON.stringify(exportBookMetaMap()),
      wordGameJson: JSON.stringify(getWordGameStatsSnapshot()),
      preferencesJson: JSON.stringify(combinedPreferences),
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
    }, 150);
  };

  const flushIfPending = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
      void pushSnapshot();
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      flushIfPending();
    }
  };

  const handleReaderPrefsEvent = () => scheduleSync();
  window.addEventListener(READER_PREFS_EVENT, handleReaderPrefsEvent);
  window.addEventListener("pagehide", flushIfPending);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  const flushNow = () => {
    if (isHydratingFromCloud) return;
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    void pushSnapshot();
  };

  const unsubs = [
    subscribeLibrary(scheduleSync),
    subscribeFolders(flushNow),
    subscribeReadingStats(scheduleSync),
    subscribeWordGameStats(scheduleSync),
    subscribeWorkspacePrefs(scheduleSync),
    subscribeUiTypography(scheduleSync),
    subscribeUiMode(scheduleSync),
  ];

  return () => {
    flushIfPending();
    window.removeEventListener(READER_PREFS_EVENT, handleReaderPrefsEvent);
    window.removeEventListener("pagehide", flushIfPending);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    unsubs.forEach((fn) => fn());
  };
}
