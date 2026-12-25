"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  FileText,
  FolderInput,
  Heart,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { apiFetch, formatBytes } from "@/lib/api";
import { BookFrontCover, getBookSpineAccent } from "@/components/library/BookFrontCover";
import { TargetDaysInput } from "@/components/ui/TargetDaysInput";
import { setBookTargetFinishDate, updateBookMetadata } from "@/lib/localBookStore";
import type { BookItem } from "@/lib/types";

export interface PreviewableBook extends BookItem {
  status?: "reading" | "unread" | "finished";
  progressPercent?: number;
  coverDataUrl?: string;
  hasRibbon?: boolean;
  ribbonMode?: "auto" | "pinned";
  ribbonLabel?: string;
  currentPage?: number;
  totalPages?: number;
  favourite?: boolean;
  targetFinishDate?: string;
}

interface BookQuickPreviewDialogProps {
  book: PreviewableBook | null;
  isGuest?: boolean;
  onClose: () => void;
  onOpenBook?: (bookId: string) => void;
  onDelete?: (book: PreviewableBook) => void;
  onToggleFavourite?: (bookId: string) => void;
  onMoveToFolder?: (book: PreviewableBook) => void;
}

export function BookQuickPreviewDialog({
  book,
  isGuest = false,
  onClose,
  onOpenBook,
  onDelete,
  onToggleFavourite,
  onMoveToFolder,
}: BookQuickPreviewDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const [renamingBookId, setRenamingBookId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);

  // Keep native <dialog> top-layer modal synced cleanly with selected book state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (book) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [book]);

  // Progressive fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !book) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [book]);

  const activeBook = book;
  const isRenaming = Boolean(activeBook && renamingBookId === activeBook.id);

  async function handleSaveRename(e: FormEvent) {
    e.preventDefault();
    if (!activeBook) return;
    const nextTitle = renameDraft.trim();
    if (!nextTitle || nextTitle === activeBook.title) {
      setRenamingBookId(null);
      return;
    }

    setRenameSaving(true);
    updateBookMetadata(activeBook.id, { title: nextTitle });
    if (!activeBook.id.startsWith("demo-") && !activeBook.id.startsWith("local-")) {
      try {
        await apiFetch(`/api/books/${activeBook.id}`, {
          method: "PATCH",
          body: JSON.stringify({ title: nextTitle }),
        });
      } catch {
        // Local store already updated; ignore transient error
      }
    }
    setRenameSaving(false);
    setRenamingBookId(null);
  }
  const accent = getBookSpineAccent(activeBook?.title ?? "Book");
  const progress = activeBook?.progressPercent ?? 0;
  const hasPinnedRibbon = Boolean(
    activeBook?.hasRibbon && activeBook?.ribbonMode === "pinned"
  );

  function handleMoveToReader() {
    if (!activeBook) return;
    const targetId = activeBook.id;
    onClose();
    if (onOpenBook) {
      onOpenBook(targetId);
    } else {
      router.push(`/dashboard?tab=library&book=${encodeURIComponent(targetId)}`);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
      className="m-auto max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-[470px] overflow-visible border-0 bg-transparent p-0 text-[var(--text)] shadow-none"
    >
      {activeBook && (
        <div className="dialog-enter shadow-classic-hero relative overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]">
          {/* Top Book Cloth Trim Strip */}
          <div
            className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
            style={{ backgroundColor: accent.bg, color: accent.text }}
          >
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
              <FileText className="h-3.5 w-3.5 opacity-85" />
              {activeBook.format.toUpperCase()} ·{" "}
              {activeBook.id.startsWith("demo-") ? "Sample book" : formatBytes(activeBook.sizeBytes)}
            </span>

            <div className="flex items-center gap-1.5">
              {hasPinnedRibbon && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-medium text-[#F5E7C6]">
                  <Bookmark className="h-2.5 w-2.5 fill-[#D45555] text-[#D45555]" />
                  {activeBook.ribbonLabel || "Ribbon saved"}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close book preview"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/20 text-white/90 transition hover:bg-black/35"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="grid grid-cols-[106px_1fr] items-start gap-4 sm:grid-cols-[126px_1fr]">
              {/* Book Cover / First Page Miniature Preview */}
              <div className="relative overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] shadow-[4px_8px_20px_rgba(0,0,0,0.22)]">
                {activeBook.hasRibbon && activeBook.ribbonMode === "pinned" && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 right-2.5 z-10 h-5 w-3 bg-[#B83A3A] shadow-sm"
                    style={{
                      clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)",
                    }}
                  />
                )}
                <div className="aspect-[3/4] w-full p-1">
                  <BookFrontCover
                    title={activeBook.title}
                    author={activeBook.author}
                    format={activeBook.format}
                    coverDataUrl={activeBook.coverDataUrl}
                    compact
                    className={activeBook.coverDataUrl ? "rounded-[6px]" : ""}
                  />
                </div>
              </div>

              {/* Book Details + Page Snippet */}
              <div className="min-w-0">
                {isRenaming ? (
                  <form onSubmit={handleSaveRename} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      maxLength={200}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setRenamingBookId(null);
                          setRenameDraft(activeBook.title);
                        }
                      }}
                      aria-label="Book title"
                      className="min-w-0 flex-1 rounded-[8px] border border-[var(--accent)] bg-[var(--surface-2)] px-2.5 py-1 font-serif text-base font-semibold text-[var(--text)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={renameSaving || !renameDraft.trim()}
                      aria-label="Save title"
                      title="Save title"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingBookId(null);
                        setRenameDraft(activeBook.title);
                      }}
                      aria-label="Cancel rename"
                      title="Cancel"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <X className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-start gap-1.5">
                    <h1
                      id={titleId}
                      className="font-serif text-lg font-bold leading-snug text-[var(--text)] sm:text-xl"
                    >
                      {activeBook.title}
                    </h1>
                    {!isGuest && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenameDraft(activeBook.title);
                          setRenamingBookId(activeBook.id);
                        }}
                        aria-label="Rename book"
                        title="Rename book"
                        className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                )}
                <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                  {activeBook.author || "Personal Document"}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text)]">
                    {progress > 0 ? `${progress}% read` : "Unread"}
                  </span>
                  {activeBook.currentPage && activeBook.totalPages ? (
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                      Page {activeBook.currentPage} / {activeBook.totalPages}
                    </span>
                  ) : null}
                </div>

                {!isGuest && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span className="text-[var(--muted)]">
                      {activeBook.targetFinishDate
                        ? `Target: ${activeBook.targetFinishDate}`
                        : "Target:"}
                    </span>
                    {[7, 14, 30].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + days);
                          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                          setBookTargetFinishDate(activeBook.id, iso);
                        }}
                        className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                      >
                        {days}d
                      </button>
                    ))}
                    <TargetDaysInput
                      compact
                      onSelectDays={(nextIso) =>
                        setBookTargetFinishDate(activeBook.id, nextIso)
                      }
                    />
                    {activeBook.targetFinishDate && (
                      <button
                        type="button"
                        onClick={() => setBookTargetFinishDate(activeBook.id, null)}
                        className="text-[10px] font-semibold text-[var(--danger-text)] hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Progress Bar */}
            {progress > 0 && (
              <div className="mt-4">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Actions: Move to Book / Close / Optional Favourite & Delete */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5">
              <div className="flex items-center gap-1.5">
                {onToggleFavourite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavourite(activeBook.id)}
                    aria-label={
                      activeBook.favourite ? "Remove from favourites" : "Add to favourites"
                    }
                    title={
                      activeBook.favourite ? "Remove from favourites" : "Mark as favourite"
                    }
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)] transition hover:border-[var(--accent)]"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        activeBook.favourite ? "fill-[var(--accent)]" : ""
                      }`}
                      strokeWidth={1.75}
                    />
                  </button>
                )}

                {!isGuest && onMoveToFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeBook;
                      onClose();
                      onMoveToFolder(target);
                    }}
                    aria-label={`Move or copy ${activeBook.title} to folder`}
                    title="Move or copy to folder"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)] transition hover:border-[var(--accent)]"
                  >
                    <FolderInput className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}

                {!isGuest && onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeBook;
                      onClose();
                      onDelete(target);
                    }}
                    aria-label={`Move ${activeBook.title} to Trash`}
                    title="Move to Trash"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>

              <div className="flex flex-1 items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  Cancel
                </button>

                {onOpenBook ? (
                  <button
                    type="button"
                    autoFocus
                    onClick={handleMoveToReader}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
                  >
                    <BookOpen className="h-4 w-4" strokeWidth={1.85} />
                    <span>
                      {progress > 0 || hasPinnedRibbon ? "Resume Book" : "Open Book"}
                    </span>
                  </button>
                ) : (
                  <Link
                    href={`/dashboard?tab=library&book=${encodeURIComponent(activeBook.id)}`}
                    autoFocus
                    onClick={onClose}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
                  >
                    <BookOpen className="h-4 w-4" strokeWidth={1.85} />
                    <span>
                      {progress > 0 || hasPinnedRibbon ? "Resume Book" : "Open Book"}
                    </span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
