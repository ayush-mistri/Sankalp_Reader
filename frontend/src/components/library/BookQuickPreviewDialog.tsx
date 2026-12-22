"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Bookmark,
  FileText,
  FolderInput,
  Heart,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatBytes } from "@/lib/api";
import { loadLocalBookContent } from "@/lib/localBookStore";
import { getSampleBook } from "@/lib/sampleBooks";
import type { BookItem } from "@/lib/types";

export interface PreviewableBook extends BookItem {
  status?: "reading" | "unread" | "finished";
  progressPercent?: number;
  coverDataUrl?: string;
  hasRibbon?: boolean;
  ribbonMode?: "auto" | "pinned";
  ribbonLabel?: string;
  stickyBandsCount?: number;
  currentPage?: number;
  totalPages?: number;
  favourite?: boolean;
}

const PREVIEW_SPINE_COLORS = [
  { bg: "#1E4633", text: "#F5F1E8" },
  { bg: "#552828", text: "#F5F1E8" },
  { bg: "#22364A", text: "#F5F1E8" },
  { bg: "#8F6B32", text: "#FAF7F0" },
  { bg: "#4D3423", text: "#F5F1E8" },
  { bg: "#294D40", text: "#F5F1E8" },
  { bg: "#373C39", text: "#F5F1E8" },
] as const;

function getBookAccent(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return PREVIEW_SPINE_COLORS[Math.abs(hash) % PREVIEW_SPINE_COLORS.length];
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

  const [asyncSnippet, setAsyncSnippet] = useState<{
    bookId: string;
    excerpt: string;
    pageHint: string;
  } | null>(null);

  const bookId = book?.id ?? null;
  const bookFormat = book?.format ?? null;

  // Synchronous snippet for built-in sample books
  const sampleSnippet = useMemo(() => {
    if (!bookId || !bookId.startsWith("demo-")) return null;
    const sample = getSampleBook(bookId);
    const text = sample.paragraphs.slice(0, 2).join(" ");
    return {
      excerpt: text.slice(0, 210) + (text.length > 210 ? "..." : ""),
      pageHint: "Sample Book · Page 1",
    };
  }, [bookId]);

  // Async snippet for uploaded local EPUB / TXT books (skipping PDFs to avoid object URL allocation)
  useEffect(() => {
    if (!bookId || bookId.startsWith("demo-") || bookFormat === "pdf") {
      return;
    }

    let cancelled = false;
    loadLocalBookContent(bookId)
      .then((content) => {
        if (cancelled || !content || content.paragraphs.length === 0) return;
        const firstReal =
          content.paragraphs.find((p) => p.trim().length > 25) ?? content.paragraphs[0];
        if (!firstReal) return;
        const trimmed = firstReal.trim();
        setAsyncSnippet({
          bookId,
          excerpt: trimmed.slice(0, 210) + (trimmed.length > 210 ? "..." : ""),
          pageHint: content.chapters?.[0]?.title
            ? `Page 1 · ${content.chapters[0].title}`
            : "Opening Page",
        });
      })
      .catch(() => {
        // Fallback to cover / metadata preview quietly
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, bookFormat]);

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
  const accent = getBookAccent(activeBook?.title ?? "Book");
  const progress = activeBook?.progressPercent ?? 0;
  const hasPinnedRibbon = Boolean(
    activeBook?.hasRibbon && activeBook?.ribbonMode === "pinned"
  );

  const pageExcerpt =
    sampleSnippet ??
    (asyncSnippet && activeBook && asyncSnippet.bookId === activeBook.id
      ? { excerpt: asyncSnippet.excerpt, pageHint: asyncSnippet.pageHint }
      : null);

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
                  {activeBook.coverDataUrl ? (
                    <img
                      src={activeBook.coverDataUrl}
                      alt={`${activeBook.title} page preview`}
                      className="h-full w-full rounded-[6px] object-contain"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: accent.bg, color: accent.text }}
                      className="flex h-full w-full flex-col justify-between rounded-[6px] border border-black/20 p-2.5 text-left"
                    >
                      <span className="font-mono text-[8px] font-semibold uppercase tracking-wider opacity-75">
                        {activeBook.format}
                      </span>
                      <span className="line-clamp-4 font-serif text-xs font-semibold leading-snug">
                        {activeBook.title}
                      </span>
                      <span className="truncate text-[9px] opacity-80">
                        {activeBook.author || "Document"}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Book Details + Page Snippet */}
              <div className="min-w-0">
                <h1
                  id={titleId}
                  className="font-serif text-lg font-bold leading-snug text-[var(--text)] sm:text-xl"
                >
                  {activeBook.title}
                </h1>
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

                {/* Live Opening / Page Excerpt Card */}
                <div className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)]/65 p-3">
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                    {pageExcerpt
                      ? pageExcerpt.pageHint
                      : activeBook.format === "pdf"
                        ? "PDF Page Preview"
                        : "Ready to Open"}
                  </p>
                  <p className="mt-1 line-clamp-4 font-serif text-xs leading-relaxed text-[var(--text)]/90">
                    {pageExcerpt
                      ? pageExcerpt.excerpt
                      : activeBook.coverDataUrl
                        ? `Cover / Page 1 preview loaded for "${activeBook.title}". Open the book to read in full page or slide view.`
                        : `Open "${activeBook.title}" inside your reader to jump to your current page and chapters.`}
                  </p>
                </div>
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
