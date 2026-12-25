"use client";

import { useSyncExternalStore } from "react";

export type WorkspaceMode = "reader" | "student" | "custom";

export type WorkspaceFeatureKey =
  | "dashboardWordFlash"
  | "highlightsNotes";

export type WorkspaceFeatures = Record<WorkspaceFeatureKey, boolean>;

export interface WorkspacePrefsSnapshot {
  mode: WorkspaceMode;
  features: WorkspaceFeatures;
  onboardingCompleted: boolean;
  studyHintDismissed: boolean;
  updatedAt: string;
}

export type WorkspaceFeatureCategory = "dashboard" | "reader";

export interface WorkspaceFeatureMeta {
  key: WorkspaceFeatureKey;
  category: WorkspaceFeatureCategory;
  label: string;
  description: string;
}

export const WORKSPACE_STORAGE_KEY = "sankalp-workspace-mode-v1";
const WORKSPACE_EVENT = "sankalp-workspace-mode-change";

/** Set to false when Phase 2 Study Desk (notes, flashcards, stats, bands) is ready to launch. */
export const STUDY_MODE_COMING_SOON = false;

export const READER_FEATURES: WorkspaceFeatures = {
  dashboardWordFlash: false,
  highlightsNotes: false,
};

export const STUDENT_FEATURES: WorkspaceFeatures = {
  dashboardWordFlash: false,
  highlightsNotes: false,
};

export const WORKSPACE_FEATURE_META: WorkspaceFeatureMeta[] = [
  {
    key: "dashboardWordFlash",
    category: "dashboard",
    label: "Word Flash streak card",
    description:
      "Show your Word Flash game streak, accuracy, and quick Play link on Overview.",
  },
  {
    key: "highlightsNotes",
    category: "reader",
    label: "Margin notes drawer",
    description:
      "Show the slide margin notes drawer and inline selection note creator inside the reader.",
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
  mode: "student",
  features: STUDENT_FEATURES,
  onboardingCompleted: true,
  studyHintDismissed: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const listeners = new Set<() => void>();
let cachedSnapshot: WorkspacePrefsSnapshot = CLIENT_UNCONFIGURED_PREFS;

function noopSubscribe(): () => void {
  return () => {};
}

function featuresEqual(a: WorkspaceFeatures, b: WorkspaceFeatures): boolean {
  return (
    a.dashboardWordFlash === b.dashboardWordFlash &&
    a.highlightsNotes === b.highlightsNotes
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
    dashboardWordFlash:
      typeof rawFeatures?.dashboardWordFlash === "boolean"
        ? rawFeatures.dashboardWordFlash
        : fallback.dashboardWordFlash,
    highlightsNotes:
      typeof rawFeatures?.highlightsNotes === "boolean"
        ? rawFeatures.highlightsNotes
        : fallback.highlightsNotes,
  };
}

export function resetWorkspaceDefaults(): void {
  writeWorkspacePrefs({
    mode: "student",
    features: { ...STUDENT_FEATURES },
    onboardingCompleted: true,
    studyHintDismissed: false,
    updatedAt: new Date().toISOString(),
  });
}

function emitWorkspaceChange(): void {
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
  return cachedSnapshot;
}

export function hydrateWorkspacePrefsFromCloud(raw: string | null | undefined): void {
  if (typeof window === "undefined") return;
  cachedSnapshot = parseSnapshot(raw ?? null);
  emitWorkspaceChange();
}

export function resetWorkspacePrefs(): void {
  cachedSnapshot = CLIENT_UNCONFIGURED_PREFS;
  emitWorkspaceChange();
}

export function subscribeWorkspacePrefs(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleCustom = () => {
    listener();
  };

  window.addEventListener(WORKSPACE_EVENT, handleCustom);

  return () => {
    listeners.delete(listener);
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
  cachedSnapshot = next;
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
