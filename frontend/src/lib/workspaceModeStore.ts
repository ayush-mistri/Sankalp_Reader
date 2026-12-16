"use client";

import { useSyncExternalStore } from "react";

export type WorkspaceMode = "reader" | "student" | "custom";

export type WorkspaceFeatureKey =
  | "highlightsNotes"
  | "flashcardsRevision"
  | "speedStats"
  | "stickyBands"
  | "collectionsTags"
  | "pdfOcr";

export type WorkspaceFeatures = Record<WorkspaceFeatureKey, boolean>;

export interface WorkspacePrefsSnapshot {
  mode: WorkspaceMode;
  features: WorkspaceFeatures;
  onboardingCompleted: boolean;
  studyHintDismissed: boolean;
  updatedAt: string;
}

export interface WorkspaceFeatureMeta {
  key: WorkspaceFeatureKey;
  label: string;
  description: string;
}

export const WORKSPACE_STORAGE_KEY = "sankalp-workspace-mode-v1";
const WORKSPACE_EVENT = "sankalp-workspace-mode-change";

/** Set to false when Phase 2 Study Desk (notes, flashcards, stats, bands) is ready to launch. */
export const STUDY_MODE_COMING_SOON = true;

export const READER_FEATURES: WorkspaceFeatures = {
  highlightsNotes: false,
  flashcardsRevision: false,
  speedStats: false,
  stickyBands: false,
  collectionsTags: false,
  pdfOcr: false,
};

export const STUDENT_FEATURES: WorkspaceFeatures = {
  highlightsNotes: true,
  flashcardsRevision: true,
  speedStats: true,
  stickyBands: true,
  collectionsTags: true,
  pdfOcr: true,
};

export const WORKSPACE_FEATURE_META: WorkspaceFeatureMeta[] = [
  {
    key: "highlightsNotes",
    label: "Ink highlights & margin notes",
    description:
      "Show the 18-ink highlighter palette, selection note creator, and slide margin notes drawer inside the reader.",
  },
  {
    key: "flashcardsRevision",
    label: "Flashcards & daily revision",
    description:
      "Show Active Recall flashcards, SM-2 revision queue, and one-click card creation from book selections.",
  },
  {
    key: "speedStats",
    label: "Reading speed & focus analytics",
    description:
      "Show Reading speed (WPM), Deep focus sessions, and Weekly reading rhythm insights on Overview.",
  },
  {
    key: "stickyBands",
    label: "Writable sticky bands",
    description:
      "Enable physical-style removable sticky index bands you can write notes on and pin to any slide.",
  },
  {
    key: "collectionsTags",
    label: "Collections, topics & note counts",
    description:
      "Show study collection filters and per-book note counters across the Library.",
  },
  {
    key: "pdfOcr",
    label: "PDF text & study conversion prompt",
    description:
      "Show scanned PDF study extraction notices when opening image-based PDFs.",
  },
];

// Deterministic SSR snapshot prevents hydration mismatches before localStorage loads.
const SERVER_WORKSPACE_PREFS: WorkspacePrefsSnapshot = {
  mode: STUDY_MODE_COMING_SOON ? "reader" : "student",
  features: STUDY_MODE_COMING_SOON ? READER_FEATURES : STUDENT_FEATURES,
  onboardingCompleted: true,
  studyHintDismissed: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const CLIENT_UNCONFIGURED_PREFS: WorkspacePrefsSnapshot = {
  mode: STUDY_MODE_COMING_SOON ? "reader" : "student",
  features: STUDY_MODE_COMING_SOON ? READER_FEATURES : STUDENT_FEATURES,
  onboardingCompleted: STUDY_MODE_COMING_SOON,
  studyHintDismissed: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSnapshot: WorkspacePrefsSnapshot = CLIENT_UNCONFIGURED_PREFS;

function noopSubscribe(): () => void {
  return () => {};
}

function featuresEqual(a: WorkspaceFeatures, b: WorkspaceFeatures): boolean {
  return (
    a.highlightsNotes === b.highlightsNotes &&
    a.flashcardsRevision === b.flashcardsRevision &&
    a.speedStats === b.speedStats &&
    a.stickyBands === b.stickyBands &&
    a.collectionsTags === b.collectionsTags &&
    a.pdfOcr === b.pdfOcr
  );
}

function inferModeFromFeatures(
  requestedMode: WorkspaceMode,
  features: WorkspaceFeatures,
): WorkspaceMode {
  if (featuresEqual(features, READER_FEATURES)) return "reader";
  if (featuresEqual(features, STUDENT_FEATURES)) return "student";
  return requestedMode === "reader" || requestedMode === "student"
    ? "custom"
    : requestedMode;
}

function normalizeFeatures(
  rawFeatures: Partial<Record<WorkspaceFeatureKey, unknown>> | undefined,
  fallback: WorkspaceFeatures,
): WorkspaceFeatures {
  return {
    highlightsNotes:
      typeof rawFeatures?.highlightsNotes === "boolean"
        ? rawFeatures.highlightsNotes
        : fallback.highlightsNotes,
    flashcardsRevision:
      typeof rawFeatures?.flashcardsRevision === "boolean"
        ? rawFeatures.flashcardsRevision
        : fallback.flashcardsRevision,
    speedStats:
      typeof rawFeatures?.speedStats === "boolean"
        ? rawFeatures.speedStats
        : fallback.speedStats,
    stickyBands:
      typeof rawFeatures?.stickyBands === "boolean"
        ? rawFeatures.stickyBands
        : fallback.stickyBands,
    collectionsTags:
      typeof rawFeatures?.collectionsTags === "boolean"
        ? rawFeatures.collectionsTags
        : fallback.collectionsTags,
    pdfOcr:
      typeof rawFeatures?.pdfOcr === "boolean"
        ? rawFeatures.pdfOcr
        : fallback.pdfOcr,
  };
}

function emitWorkspaceChange(): void {
  cachedRaw = undefined;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(WORKSPACE_EVENT));
  }
  listeners.forEach((listener) => listener());
}

function parseSnapshot(raw: string | null): WorkspacePrefsSnapshot {
  if (!raw) {
    return CLIENT_UNCONFIGURED_PREFS;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<WorkspacePrefsSnapshot>;
    const rawMode: WorkspaceMode =
      parsed.mode === "reader" ||
      parsed.mode === "student" ||
      parsed.mode === "custom"
        ? parsed.mode
        : "student";

    const baseFeatures =
      rawMode === "reader" ? READER_FEATURES : STUDENT_FEATURES;
    const features = normalizeFeatures(parsed.features, baseFeatures);
    const mode = inferModeFromFeatures(rawMode, features);

    return {
      mode: STUDY_MODE_COMING_SOON ? "reader" : mode,
      features: STUDY_MODE_COMING_SOON ? READER_FEATURES : features,
      onboardingCompleted:
        typeof parsed.onboardingCompleted === "boolean"
          ? parsed.onboardingCompleted
          : true,
      studyHintDismissed: Boolean(parsed.studyHintDismissed),
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : "2026-01-01T00:00:00.000Z",
    };
  } catch {
    return CLIENT_UNCONFIGURED_PREFS;
  }
}

export function getServerWorkspacePrefsSnapshot(): WorkspacePrefsSnapshot {
  return SERVER_WORKSPACE_PREFS;
}

export function getWorkspacePrefsSnapshot(): WorkspacePrefsSnapshot {
  if (typeof window === "undefined") {
    return SERVER_WORKSPACE_PREFS;
  }

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
  } catch {
    raw = null;
  }

  if (cachedRaw !== undefined && raw === cachedRaw) {
    return cachedSnapshot;
  }

  cachedRaw = raw;
  cachedSnapshot = parseSnapshot(raw);
  return cachedSnapshot;
}

export function subscribeWorkspacePrefs(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === WORKSPACE_STORAGE_KEY || event.key === null) {
      cachedRaw = undefined;
      listener();
    }
  };

  const handleCustom = () => {
    cachedRaw = undefined;
    listener();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(WORKSPACE_EVENT, handleCustom);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(WORKSPACE_EVENT, handleCustom);
  };
}

export function useWorkspacePrefs(): {
  prefs: WorkspacePrefsSnapshot;
  hydrated: boolean;
} {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const prefs = useSyncExternalStore(
    subscribeWorkspacePrefs,
    getWorkspacePrefsSnapshot,
    getServerWorkspacePrefsSnapshot,
  );

  return { prefs, hydrated };
}

function writeWorkspacePrefs(next: WorkspacePrefsSnapshot): WorkspacePrefsSnapshot {
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedSnapshot = next;
    } catch {
      cachedRaw = undefined;
      cachedSnapshot = next;
    }
  }
  emitWorkspaceChange();
  return next;
}

export function setWorkspaceMode(mode: WorkspaceMode): WorkspacePrefsSnapshot {
  const current = getWorkspacePrefsSnapshot();
  if (STUDY_MODE_COMING_SOON) {
    return writeWorkspacePrefs({
      ...current,
      mode: "reader",
      features: { ...READER_FEATURES },
      onboardingCompleted: true,
      updatedAt: new Date().toISOString(),
    });
  }

  const nextFeatures =
    mode === "reader"
      ? { ...READER_FEATURES }
      : mode === "student"
        ? { ...STUDENT_FEATURES }
        : { ...current.features };

  return writeWorkspacePrefs({
    ...current,
    mode,
    features: nextFeatures,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString(),
  });
}

export function toggleWorkspaceFeature(
  key: WorkspaceFeatureKey,
): WorkspacePrefsSnapshot {
  const current = getWorkspacePrefsSnapshot();
  if (STUDY_MODE_COMING_SOON) {
    return current;
  }

  const nextFeatures: WorkspaceFeatures = {
    ...current.features,
    [key]: !current.features[key],
  };

  return writeWorkspacePrefs({
    ...current,
    mode: inferModeFromFeatures("custom", nextFeatures),
    features: nextFeatures,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString(),
  });
}

export function setWorkspaceFeatures(
  patch: Partial<WorkspaceFeatures>,
): WorkspacePrefsSnapshot {
  const current = getWorkspacePrefsSnapshot();
  if (STUDY_MODE_COMING_SOON) {
    return current;
  }

  const nextFeatures: WorkspaceFeatures = {
    ...current.features,
    ...patch,
  };

  return writeWorkspacePrefs({
    ...current,
    mode: inferModeFromFeatures("custom", nextFeatures),
    features: nextFeatures,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString(),
  });
}

export function completeWorkspaceOnboarding(
  mode: "reader" | "student",
): WorkspacePrefsSnapshot {
  const current = getWorkspacePrefsSnapshot();
  const effectiveMode = STUDY_MODE_COMING_SOON ? "reader" : mode;
  const nextFeatures =
    effectiveMode === "reader" ? { ...READER_FEATURES } : { ...STUDENT_FEATURES };

  return writeWorkspacePrefs({
    ...current,
    mode: effectiveMode,
    features: nextFeatures,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString(),
  });
}

export function reopenWorkspaceOnboarding(): WorkspacePrefsSnapshot {
  const current = getWorkspacePrefsSnapshot();
  return writeWorkspacePrefs({
    ...current,
    onboardingCompleted: false,
    updatedAt: new Date().toISOString(),
  });
}

export function dismissStudyHint(): WorkspacePrefsSnapshot {
  const current = getWorkspacePrefsSnapshot();
  if (current.studyHintDismissed) return current;
  return writeWorkspacePrefs({
    ...current,
    studyHintDismissed: true,
    updatedAt: new Date().toISOString(),
  });
}
