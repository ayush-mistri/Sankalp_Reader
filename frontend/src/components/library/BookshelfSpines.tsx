"use client";

import Link from "next/link";
import { BookOpen, Trash2 } from "lucide-react";
import { formatBytes } from "@/lib/api";
import type { BookItem } from "@/lib/types";
import { useShelfRows } from "@/lib/useShelfRows";

export interface LibraryBook extends BookItem {
  status?: "reading" | "unread" | "finished";
  progressPercent?: number;
  coverDataUrl?: string;
}

const SPINE_PALETTE = [
  { bg: "#204E3A", text: "#F2EFE9" }, // Deep emerald cloth
  { bg: "#4F2D2B", text: "#F2EFE9" }, // Oxblood linen
  { bg: "#2B3A42", text: "#F2EFE9" }, // Slate navy
  { bg: "#B89352", text: "#101512" }, // Antique gold cloth
  { bg: "#5A3E2B", text: "#F2EFE9" }, // Walnut cloth
  { bg: "#2D5244", text: "#F2EFE9" }, // Deep sage
  { bg: "#3A3F3B", text: "#F2EFE9" }, // Charcoal linen
];

function getSpineColor(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return SPINE_PALETTE[Math.abs(hash) % SPINE_PALETTE.length];
}

export function BookCoverPreview({
  title,
  author,
  format,
  coverDataUrl,
}: {
  title: string;
  author?: string | null;
  format: string;
  coverDataUrl?: string | null;
}) {
  const spine = getSpineColor(title);
  return (
    <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)]/70 p-1.5">
      {coverDataUrl ? (
        <img
          src={coverDataUrl}
          alt={`${title} cover preview`}
          className="h-full w-full rounded-[4px] object-contain"
        />
      ) : (
        <div
          style={{ backgroundColor: spine.bg, color: spine.text }}
          className="flex h-full w-full flex-col justify-between rounded-[4px] border border-black/20 p-2.5 text-left shadow-inner"
        >
          <span className="font-mono text-[9px] font-semibold uppercase tracking-wider opacity-75">
            {format}
          </span>
          <span className="line-clamp-4 font-serif text-xs font-semibold leading-snug">
            {title}
          </span>
          <span className="truncate text-[10px] opacity-80">{author || "Document"}</span>
        </div>
      )}
    </div>
  );
}

interface BookshelfProps {
  books: LibraryBook[];
  view: "shelf" | "grid";
  isGuest: boolean;
  onDelete: (book: LibraryBook) => void;
  onOpenBook?: (bookId: string) => void;
}

export function BookshelfSpines({ books, view, isGuest, onDelete, onOpenBook }: BookshelfProps) {
  const { containerRef: shelfContainerRef, rows: shelfRows } = useShelfRows(books, {
    enabled: view === "shelf",
    spineWidthMobile: 56,
    spineWidthDesktop: 64,
    gap: 14,
  });

  function openHrefClick(e: React.MouseEvent, bookId: string) {
    if (onOpenBook) {
      e.preventDefault();
      onOpenBook(bookId);
    }
  }

  if (view === "shelf") {
    return (
      <div className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div ref={shelfContainerRef} className="space-y-4">
          {shelfRows.map((rowBooks, rowIdx) => (
            <div key={`shelf-row-${rowIdx}`} className="pt-4">
              <div className="flex items-end gap-3.5 px-2">
                {rowBooks.map((book) => {
                  const spine = getSpineColor(book.title);
                  const progress = book.progressPercent ?? 0;

                  return (
                    <div key={book.id} className="group relative flex shrink-0 flex-col items-center">
                      {!isGuest && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onDelete(book);
                          }}
                          aria-label={`Delete ${book.title}`}
                          title={`Delete ${book.title}`}
                          className="absolute -top-2.5 -right-2 z-20 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--danger-text)] opacity-0 shadow-sm transition-opacity hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 max-sm:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={1.9} />
                        </button>
                      )}

                      <Link
                        href={`/reader/${encodeURIComponent(book.id)}`}
                        onClick={(e) => openHrefClick(e, book.id)}
                        title={`${book.title} (${book.format.toUpperCase()})`}
                        style={{ backgroundColor: spine.bg, color: spine.text }}
                        className="book-spine relative flex h-56 w-14 sm:w-16 flex-col items-center justify-between rounded-t-[6px] border border-black/25 px-1.5 py-3 shadow-[4px_8px_18px_rgba(0,0,0,0.42)] hover:outline-2 hover:outline-offset-2 hover:outline-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      >
                        <span className="h-1 w-full rounded-full bg-white/20" aria-hidden="true" />

                        <span
                          className="my-2 overflow-hidden text-ellipsis whitespace-nowrap font-serif text-[13px] font-semibold tracking-wide"
                          style={{
                            writingMode: "vertical-rl",
                            transform: "rotate(180deg)",
                            maxHeight: "145px",
                          }}
                        >
                          {book.title}
                        </span>

                        <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider">
                          {book.format}
                        </span>

                        {progress > 0 && (
                          <span
                            className="absolute bottom-0 left-0 h-1 bg-[#D4A359]"
                            style={{ width: `${progress}%` }}
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    </div>
                  );
                })}
              </div>

              {/* Classic Oak Shelf Ledge */}
              <div
                className="h-3.5 w-full rounded-full border-t border-[var(--shelf-ledge-border)] bg-[var(--shelf-ledge)] shadow-[0_6px_16px_rgba(0,0,0,0.42)]"
                aria-hidden="true"
              />
            </div>
          ))}
        </div>

        <p className="mt-4 text-xs text-[var(--muted)]">
          {isGuest
            ? "Select any spine to open it directly inside your reading workspace."
            : "Select any spine to open it, or hover a spine to move it to Trash."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {books.map((book) => {
        const spine = getSpineColor(book.title);
        const progress = book.progressPercent ?? 0;

        return (
          <article
            key={book.id}
            className="hover-lift shadow-classic-card flex flex-col justify-between rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-2.5 sm:p-3"
          >
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  style={{ backgroundColor: spine.bg, color: spine.text }}
                  className="rounded-[5px] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                >
                  {book.format}
                </span>
                {progress > 0 && (
                  <span className="font-mono text-[10px] tabular-nums text-[var(--muted)]">
                    {progress}%
                  </span>
                )}
              </div>

              <Link
                href={`/reader/${encodeURIComponent(book.id)}`}
                onClick={(e) => openHrefClick(e, book.id)}
                className="mt-2 block"
              >
                <BookCoverPreview
                  title={book.title}
                  author={book.author}
                  format={book.format}
                  coverDataUrl={book.coverDataUrl}
                />
              </Link>

              <Link
                href={`/reader/${encodeURIComponent(book.id)}`}
                onClick={(e) => openHrefClick(e, book.id)}
                title={book.title}
                className="mt-2 line-clamp-2 font-serif text-[13px] font-semibold leading-snug text-[var(--text)] hover:text-[var(--accent)]"
              >
                {book.title}
              </Link>
              <p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">
                {book.author || "Personal Document"} · {formatBytes(book.sizeBytes)}
              </p>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[var(--border)] pt-2">
              <Link
                href={`/reader/${encodeURIComponent(book.id)}`}
                onClick={(e) => openHrefClick(e, book.id)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Read</span>
              </Link>
              {!isGuest && (
                <button
                  type="button"
                  onClick={() => onDelete(book)}
                  aria-label={`Delete ${book.title}`}
                  title={`Delete ${book.title}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] text-[var(--muted)] hover:border-[#C85A5A] hover:text-[#C85A5A]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
