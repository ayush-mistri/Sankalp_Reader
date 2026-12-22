"use client";

import { useEffect } from "react";
import { BookOpen, Check, GraduationCap, ShieldCheck, Sparkles, X } from "lucide-react";
import {
  completeWorkspaceOnboarding,
  STUDY_MODE_COMING_SOON,
  type WorkspaceMode,
} from "@/lib/workspaceModeStore";
import { useScrollLock } from "@/lib/useScrollLock";

interface WorkspaceModeModalProps {
  open: boolean;
  currentMode?: WorkspaceMode;
  onSelected?: (mode: "reader" | "student") => void;
}

export function WorkspaceModeModal({
  open,
  currentMode = "student",
  onSelected,
}: WorkspaceModeModalProps) {
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        const fallback: "reader" | "student" =
          currentMode === "reader" ? "reader" : "student";
        completeWorkspaceOnboarding(fallback);
        onSelected?.(fallback);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, currentMode, onSelected]);

  if (!open) return null;

  const chooseMode = (mode: "reader" | "student") => {
    completeWorkspaceOnboarding(mode);
    onSelected?.(mode);
  };

  return (
    <div
      onClick={() => chooseMode(currentMode === "reader" ? "reader" : "student")}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-mode-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="shadow-classic-card relative max-h-[92vh] w-full max-w-3xl cursor-default overflow-y-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-8"
      >
        <button
          type="button"
          onClick={() => chooseMode(currentMode === "reader" ? "reader" : "student")}
          aria-label={STUDY_MODE_COMING_SOON ? "Close preview" : "Continue with default study desk"}
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-8">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            <Sparkles className="h-3.5 w-3.5" />
            {STUDY_MODE_COMING_SOON ? "Workspace Preview" : "Choose your workspace"}
          </div>
          <h2
            id="workspace-mode-modal-title"
            className="mt-3 font-serif text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl"
          >
            {STUDY_MODE_COMING_SOON
              ? "Just Read is active · Study Desk is coming soon"
              : "How do you want to use Sankalp today?"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
            {STUDY_MODE_COMING_SOON ? (
              <>
                Reader Mode is ready on your shared{" "}
                <strong className="font-semibold text-[var(--text)]">100 MB</strong>{" "}
                library vault. Study tools are coming next — your books, Silk Ribbons, and progress will carry over automatically.
              </>
            ) : (
              <>
                One app, shared <strong className="font-semibold text-[var(--text)]">100 MB</strong> library vault.
                Pick a clean reading sanctuary or the full study desk — you can switch anytime without losing a single book, Silk Ribbon, or note.
              </>
            )}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Card 1: Just Read */}
          <button
            type="button"
            onClick={() => chooseMode("reader")}
            className="group relative flex flex-col justify-between rounded-[18px] border border-[var(--border)] bg-[var(--surface-2)] p-5 text-left transition-all duration-200 hover:-translate-y-1 hover:border-[var(--accent)] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <div className="w-full">
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)] shadow-sm transition group-hover:scale-105">
                  <BookOpen className="h-5 w-5" />
                </span>
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Quiet Focus
                </span>
              </div>

              <h3 className="mt-4 font-serif text-xl font-bold text-[var(--text)]">
                Just read
              </h3>
              <p className="mt-1 text-xs font-medium text-[var(--accent)]">
                Reader Mode · Distraction-free desk
              </p>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                For casual and daily readers who want a peaceful digital book without flashcards, focus gauges, or annotation clutter.
              </p>

              <ul className="mt-4 space-y-2 text-xs text-[var(--text)]">
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <span>3D Bookshelf, Silk Ribbon &amp; auto-resume</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <span>Daily reading goal &amp; streak tracker</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <span>Search, Contents rail, Dictionary &amp; Read Aloud</span>
                </li>
              </ul>
            </div>

            <span className="mt-5 inline-flex w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text)] transition group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-fg)]">
              {STUDY_MODE_COMING_SOON ? "Continue in Reader mode" : "Start in Reader mode"}
            </span>
          </button>

          {/* Card 2: Read and Study */}
          {STUDY_MODE_COMING_SOON ? (
            <div
              aria-disabled="true"
              className="relative flex flex-col justify-between rounded-[18px] border border-[var(--border)] bg-[var(--surface-2)]/65 p-5 text-left opacity-90"
            >
              <div className="w-full">
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] shadow-sm">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                    Coming Soon
                  </span>
                </div>

                <h3 className="mt-4 font-serif text-xl font-bold text-[var(--text)]">
                  Read and study
                </h3>
                <p className="mt-1 text-xs font-medium text-[var(--eyebrow)]">
                  Student Mode · Launching in Phase 2
                </p>
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                  Everything in Reader mode plus deep retention workflows built for students, researchers, and competitive exams.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-[var(--muted)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--eyebrow)]" />
                    <span>18-ink highlights, margin notes &amp; sticky bands</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--eyebrow)]" />
                    <span>SM-2 flashcards, revision queue &amp; speed WPM</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--eyebrow)]" />
                    <span>Topic collections &amp; scanned PDF study tools</span>
                  </li>
                </ul>
              </div>

              <span className="mt-5 inline-flex w-full items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--muted)]">
                Coming Soon · Phase 2
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => chooseMode("student")}
              className="group relative flex flex-col justify-between rounded-[18px] border-2 border-[var(--accent)]/60 bg-[var(--surface-2)] p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[var(--accent)] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <div className="w-full">
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm transition group-hover:scale-105">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                    Full Study Desk
                  </span>
                </div>

                <h3 className="mt-4 font-serif text-xl font-bold text-[var(--text)]">
                  Read and study
                </h3>
                <p className="mt-1 text-xs font-medium text-[var(--accent)]">
                  Student Mode · Retention &amp; exams
                </p>
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                  Everything in Reader mode plus deep retention workflows built for students, researchers, and competitive exams.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-[var(--text)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span>18-ink highlights, margin notes &amp; sticky bands</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span>SM-2 flashcards, revision queue &amp; speed WPM</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span>Topic collections &amp; scanned PDF study tools</span>
                  </li>
                </ul>
              </div>

              <span className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition group-hover:opacity-95">
                Open full Study Desk
              </span>
            </button>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span>
              You can change this anytime. Switching modes hides or reveals features without deleting your saved data.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
