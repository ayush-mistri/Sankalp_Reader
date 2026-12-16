"use client";

import {
  BookOpen,
  GraduationCap,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  reopenWorkspaceOnboarding,
  setWorkspaceMode,
  STUDY_MODE_COMING_SOON,
  toggleWorkspaceFeature,
  useWorkspacePrefs,
  WORKSPACE_FEATURE_META,
  type WorkspaceMode,
} from "@/lib/workspaceModeStore";

interface WorkspaceModeSwitchProps {
  onOpenCustomSettings?: () => void;
  className?: string;
  fullWidth?: boolean;
}

export function WorkspaceModeSwitch({
  onOpenCustomSettings,
  className = "",
  fullWidth = false,
}: WorkspaceModeSwitchProps) {
  const { prefs, hydrated } = useWorkspacePrefs();
  const effectiveMode: WorkspaceMode = hydrated ? prefs.mode : "student";

  const isReader = effectiveMode === "reader";
  const isStudent = effectiveMode === "student";
  const isCustom = effectiveMode === "custom";

  return (
    <div
      className={`inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 shadow-sm ${
        fullWidth ? "w-full justify-between" : ""
      } ${className}`}
      role="group"
      aria-label="Workspace mode switch"
      title="Switch between Just Read and Study Desk anytime (keeps all books & notes safe)"
    >
      <button
        type="button"
        onClick={() => setWorkspaceMode("reader")}
        aria-pressed={isReader}
        className={`inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold transition ${
          fullWidth ? "flex-1" : ""
        } ${
          isReader
            ? "bg-[var(--surface)] text-[var(--accent)] shadow-sm ring-1 ring-[var(--border)]"
            : "text-[var(--muted)] hover:text-[var(--text)]"
        }`}
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0" />
        <span className={fullWidth ? "inline" : "hidden lg:inline"}>Just Read</span>
        {!fullWidth && <span className="lg:hidden">Read</span>}
      </button>

      <button
        type="button"
        onClick={() =>
          STUDY_MODE_COMING_SOON
            ? reopenWorkspaceOnboarding()
            : setWorkspaceMode("student")
        }
        aria-pressed={!STUDY_MODE_COMING_SOON && isStudent}
        title={
          STUDY_MODE_COMING_SOON
            ? "Study Desk is coming soon — click to preview"
            : "Switch to Study Desk"
        }
        className={`inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold transition ${
          fullWidth ? "flex-1" : ""
        } ${
          !STUDY_MODE_COMING_SOON && isStudent
            ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm"
            : "text-[var(--muted)] hover:text-[var(--text)]"
        }`}
      >
        <GraduationCap className="h-3.5 w-3.5 shrink-0" />
        <span className={fullWidth ? "inline" : "hidden lg:inline"}>Study Desk</span>
        {!fullWidth && <span className="lg:hidden">Study</span>}
        {STUDY_MODE_COMING_SOON && (
          <span className="ml-0.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-1.5 py-[1px] text-[8.5px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
            Soon
          </span>
        )}
      </button>

      {!STUDY_MODE_COMING_SOON && isCustom && (
        <button
          type="button"
          onClick={onOpenCustomSettings}
          title="Custom feature selection active — click to configure in Settings"
          className="ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] font-semibold text-[var(--eyebrow)] transition hover:border-[var(--accent)]"
        >
          <SlidersHorizontal className="h-3 w-3 shrink-0" />
          <span>Custom</span>
        </button>
      )}
    </div>
  );
}

export function WorkspaceModeSettingsCard() {
  const { prefs, hydrated } = useWorkspacePrefs();
  const mode: WorkspaceMode = hydrated ? prefs.mode : "student";
  const features = prefs.features;

  const activeModeLabel =
    mode === "reader"
      ? "Just Read"
      : mode === "student"
        ? "Study Desk"
        : "Custom Setup";

  return (
    <section className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-lg font-bold text-[var(--text)] sm:text-xl">
              Workspace Mode &amp; Study Tools
            </h2>
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--eyebrow)]">
              {STUDY_MODE_COMING_SOON ? "Just Read · Active" : activeModeLabel}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
            {STUDY_MODE_COMING_SOON
              ? "Just Read is active now. Study Desk tools (notes, flashcards, sticky bands, stats) are coming soon."
              : "Switch between a calm reading desk and the full study toolkit, or toggle individual tools below."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => reopenWorkspaceOnboarding()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          {STUDY_MODE_COMING_SOON ? "Preview Study Desk" : "Preview welcome cards"}
        </button>
      </div>

      {/* Preset Picker */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setWorkspaceMode("reader")}
          aria-pressed={mode === "reader"}
          className={`flex flex-col items-start rounded-[14px] border p-3.5 text-left transition ${
            mode === "reader"
              ? "border-[var(--accent)] bg-[var(--surface-2)] ring-1 ring-[var(--accent)]"
              : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/60"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
              <BookOpen className="h-4 w-4 text-[var(--accent)]" />
              Just read
            </span>
            {STUDY_MODE_COMING_SOON && (
              <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
                Active
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
            Quiet book reader, shelf, ribbons, daily goal, search &amp; voice.
          </p>
        </button>

        <button
          type="button"
          disabled={STUDY_MODE_COMING_SOON}
          onClick={() => setWorkspaceMode("student")}
          aria-pressed={!STUDY_MODE_COMING_SOON && mode === "student"}
          className={`flex flex-col items-start rounded-[14px] border p-3.5 text-left transition ${
            STUDY_MODE_COMING_SOON
              ? "cursor-not-allowed border-[var(--border)] bg-[var(--surface-2)]/60 opacity-80"
              : mode === "student"
                ? "border-[var(--accent)] bg-[var(--surface-2)] ring-1 ring-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/60"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
              <GraduationCap className="h-4 w-4 text-[var(--eyebrow)]" />
              Read and study
            </span>
            {STUDY_MODE_COMING_SOON && (
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                Soon
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
            Full desk with highlights, sticky bands, flashcards &amp; WPM stats.
          </p>
        </button>

        <button
          type="button"
          disabled={STUDY_MODE_COMING_SOON}
          onClick={() => setWorkspaceMode("custom")}
          aria-pressed={!STUDY_MODE_COMING_SOON && mode === "custom"}
          className={`flex flex-col items-start rounded-[14px] border p-3.5 text-left transition ${
            STUDY_MODE_COMING_SOON
              ? "cursor-not-allowed border-[var(--border)] bg-[var(--surface-2)]/60 opacity-80"
              : mode === "custom"
                ? "border-[var(--accent)] bg-[var(--surface-2)] ring-1 ring-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/60"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
              <SlidersHorizontal className="h-4 w-4 text-[var(--eyebrow)]" />
              Custom mix
            </span>
            {STUDY_MODE_COMING_SOON && (
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                Soon
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
            Pick any combination of study tools individually below.
          </p>
        </button>
      </div>

      {/* Feature Toggles */}
      <div className="mt-5 space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
          {STUDY_MODE_COMING_SOON
            ? "Study Tools · Coming Soon in Phase 2"
            : "Study Tools (Individual Controls)"}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {WORKSPACE_FEATURE_META.map((item) => {
            const enabled = !STUDY_MODE_COMING_SOON && (hydrated ? features[item.key] : true);
            return (
              <div
                key={item.key}
                className="flex items-start justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text)]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
                    {item.description}
                  </p>
                </div>

                {STUDY_MODE_COMING_SOON ? (
                  <span className="mt-0.5 shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                    Soon
                  </span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${item.label}`}
                    onClick={() => toggleWorkspaceFeature(item.key)}
                    className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      enabled
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--surface)]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        enabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Non-destructive Storage Guarantee */}
      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5 text-xs text-[var(--muted)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>
          <strong className="font-semibold text-[var(--text)]">
            Shared vault &amp; non-destructive switching:
          </strong>{" "}
          turning off a tool only hides it from the interface. All uploaded books, Silk Ribbons, highlights, flashcards, and sticky bands remain safely stored.
        </span>
      </div>
    </section>
  );
}
