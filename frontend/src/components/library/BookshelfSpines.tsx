"use client";

import Link from "next/link";
import { BookOpen, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { BookQuickPreviewDialog } from "@/components/library/BookQuickPreviewDialog";
import { formatBytes } from "@/lib/api";
import type { BookItem } from "@/lib/types";
import { useShelfRows } from "@/lib/useShelfRows";

export interface LibraryBook extends BookItem {
  status?: "reading" | "unread" | "finished";
  progressPercent?: number;
  coverDataUrl?: string;
  hasRibbon?: boolean;
  ribbonMode?: "auto" | "pinned";
  ribbonLabel?: string;
  currentPage?: number;
  totalPages?: number;
  favourite?: boolean;
}

const SPINE_PALETTE = [
  { bg: "#1E4532", side: "#132E21", top: "#2B6247", band: "#DFB567", pages: "#EDE4D1", text: "#F6F1E5" }, // Emerald leather
  { bg: "#552727", side: "#381818", top: "#773939", band: "#E3BB70", pages: "#EDE4D1", text: "#F6F1E5" }, // Oxblood burgundy
  { bg: "#22364B", side: "#152331", top: "#355372", band: "#DFB96E", pages: "#EDE4D1", text: "#F6F1E5" }, // Oxford navy
  { bg: "#7B5B2C", side: "#543D1C", top: "#9E763B", band: "#F3D999", pages: "#EFE7D6", text: "#FAF5EA" }, // Antique saddle tan
  { bg: "#4B3221", side: "#312015", top: "#6A4730", band: "#DFB567", pages: "#EDE4D1", text: "#F6F1E5" }, // Espresso walnut
  { bg: "#294D40", side: "#193229", top: "#3C6E5B", band: "#DFBA71", pages: "#EDE4D1", text: "#F6F1E5" }, // Botanical sage
  { bg: "#323734", side: "#202422", top: "#4B524E", band: "#D9C398", pages: "#EDE4D1", text: "#F6F1E5" }, // Charcoal cloth
] as const;

const SPINE_HEIGHT_OFFSETS = [0, 6, 3, 9, 2, 7, 4] as const;

function getSpineDesign(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const palette = SPINE_PALETTE[abs % SPINE_PALETTE.length];
  const heightShift = SPINE_HEIGHT_OFFSETS[(abs >> 3) % SPINE_HEIGHT_OFFSETS.length];
  return {
    ...palette,
    mobileH: 152 + heightShift,
    desktopH: 172 + heightShift,
  };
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
  const spine = getSpineDesign(title);
  return (
    <div className="flex aspect-[4/5] max-h-[168px] sm:max-h-none sm:aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)]/70 p-1.5">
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

interface WoodBookcaseShelfProps {
  books: LibraryBook[];
  isGuest?: boolean;
  interactive?: boolean;
  defaultPerRow?: number;
  minShelves?: number;
  caption?: string;
  onOpenBook?: (bookId: string) => void;
  onDelete?: (book: LibraryBook) => void;
  onToggleFavourite?: (bookId: string) => void;
  onMoveToFolder?: (book: LibraryBook) => void;
}

/**
 * Isometric 3D right-angle book geometry (exact 5:3 projection ratio):
 * Mobile:  spine 36px, angled right cover 15px, vertical rise 9px  -> total width 51px
 * Desktop: spine 42px, angled right cover 20px, vertical rise 12px -> total width 62px
 * Both breakpoints share atan(5/3) = 59.04deg top skew and atan(3/5) = 30.96deg right-side skew,
 * keeping vertical spine typography crisp while revealing ~31deg of the angled right book cover.
 */
export function WoodBookcaseShelf({
  books,
  isGuest = false,
  interactive = true,
  defaultPerRow = 8,
  minShelves = 1,
  caption,
  onOpenBook,
  onDelete,
  onToggleFavourite,
  onMoveToFolder,
}: WoodBookcaseShelfProps) {
  const [previewBookId, setPreviewBookId] = useState<string | null>(null);
  const { containerRef: shelfContainerRef, rows: rawRows } = useShelfRows(books, {
    enabled: true,
    spineWidthMobile: 56,
    spineWidthDesktop: 66,
    gap: 6,
    innerPadding: 56,
    defaultPerRow,
  });

  const shelfRows: LibraryBook[][] =
    rawRows.length >= minShelves
      ? rawRows
      : [
          ...rawRows,
          ...Array.from({ length: minShelves - rawRows.length }, () => [] as LibraryBook[]),
        ];

  const previewBook =
    previewBookId !== null
      ? books.find((b) => b.id === previewBookId) ?? null
      : null;

  return (
    <>
      <div className="mx-auto w-full select-none">
        {/* Solid-Wood Crown Top Pediment / Cornice */}
        <div
          aria-hidden="true"
          className="relative mx-0 h-3 sm:h-3.5 rounded-t-[6px] border border-[#3E2716]/75 shadow-[0_6px_14px_rgba(0,0,0,0.34)]"
          style={{
            background:
              "linear-gradient(180deg, #986E46 0%, #7C5634 45%, #593B21 100%)",
          }}
        >
          <span className="block h-[1.5px] w-full rounded-t-[5px] bg-white/25" />
        </div>

        {/* Cabinet Body: Left & Right Solid Oak Pillars + Recessed Plank-Backed Bays */}
        <div
          className="relative flex items-stretch border-x border-[#3B2414]/80 px-2 sm:px-3.5 shadow-[0_18px_38px_rgba(0,0,0,0.38)]"
          style={{
            background:
              "linear-gradient(90deg, #5F3F24 0%, #835C38 45%, #67462A 100%)",
          }}
        >
          {/* Left Oak Frame Pillar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-2 sm:w-3.5 border-r border-black/35 bg-gradient-to-r from-black/15 via-white/10 to-black/25"
          />
          {/* Right Oak Frame Pillar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-2 sm:w-3.5 border-l border-black/35 bg-gradient-to-l from-black/15 via-white/10 to-black/25"
          />

          {/* Recessed Interior Cabinet Compartments */}
          <div ref={shelfContainerRef} className="w-full min-w-0">
            {shelfRows.map((rowBooks, rowIdx) => (
              <div key={`wood-shelf-${rowIdx}`} className="relative">
                {/* Tongue-and-Groove Vertical Plank Backing + Shelf Recess Shadow */}
                <div
                  className="relative flex min-h-[188px] sm:min-h-[214px] items-end px-2.5 sm:px-4 pt-6 pb-0 shadow-[inset_0_12px_22px_rgba(0,0,0,0.52),inset_4px_0_12px_rgba(0,0,0,0.35),inset_-4px_0_12px_rgba(0,0,0,0.35)]"
                  style={{
                    backgroundColor: "#26180F",
                    backgroundImage:
                      "linear-gradient(180deg, rgba(0,0,0,0.44) 0%, rgba(45,28,16,0.12) 44%, rgba(0,0,0,0.28) 100%), repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 1px, rgba(94,63,36,0.14) 1px, rgba(94,63,36,0.14) 24px, rgba(255,216,170,0.04) 24px, rgba(255,216,170,0.04) 25px)",
                  }}
                >
                  {rowBooks.length === 0 ? (
                    <span className="pb-4 text-[11px] font-medium text-[#B9A48A]/55">
                      Empty shelf space
                    </span>
                  ) : (
                    <div className="relative z-10 -mb-[9px] sm:-mb-[12px] flex items-end gap-1.5 sm:gap-2">
                      {rowBooks.map((book, idx) => {
                        const spine = getSpineDesign(book.title);
                        const progress = book.progressPercent ?? 0;
                        const hasMarkedRibbon = Boolean(
                          book.hasRibbon && book.ribbonMode === "pinned"
                        );

                        const spineProps = {
                          style: {
                            "--spine-h": `${spine.mobileH}px`,
                            "--spine-h-sm": `${spine.desktopH}px`,
                            zIndex: idx + 1,
                          } as CSSProperties,
                          title: interactive
                            ? hasMarkedRibbon && book.ribbonLabel
                              ? `${book.title} (${book.format.toUpperCase()}) · Ribbon: ${book.ribbonLabel}`
                              : `${book.title} (${book.format.toUpperCase()}) · Click to preview page`
                            : `${book.title} (${book.format.toUpperCase()})`,
                        };

                        const spineContent = (
                          <>
                            {/* Subtle Cast Floor & Neighbor Shadow */}
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute bottom-0 left-1 right-0 h-3 rounded-full bg-black/45 blur-[4px] transition-opacity group-hover:opacity-65"
                            />

                            {/* 1. Top 3D Angled Face (Upper Board Rim + Recessed Cream Pages) */}
                            <span
                              aria-hidden="true"
                              className="absolute top-0 left-0 block h-[9px] sm:h-[12px] w-[36px] sm:w-[42px] origin-bottom-left border-t border-white/25"
                              style={{
                                transform: "skewX(-59.04deg)",
                                background: `linear-gradient(90deg, ${spine.top} 0%, ${spine.top} 14%, ${spine.pages} 16%, ${spine.pages} 84%, ${spine.side} 86%, ${spine.side} 100%)`,
                                boxShadow: "inset 0 2px 3px rgba(0,0,0,0.18)",
                              }}
                            />

                            {/* 2. Front Upright Curved Spine Face */}
                            <span
                              className="absolute top-[9px] sm:top-[12px] left-0 flex h-[var(--spine-h)] sm:h-[var(--spine-h-sm)] w-[36px] sm:w-[42px] flex-col items-center justify-between overflow-hidden rounded-bl-[2px] border-l border-white/20 px-0.5 py-1.5 sm:py-2 shadow-[-2px_0_6px_rgba(0,0,0,0.35)]"
                              style={{
                                backgroundColor: spine.bg,
                                color: spine.text,
                                backgroundImage:
                                  "linear-gradient(90deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 36%, rgba(0,0,0,0.30) 100%)",
                              }}
                            >
                              {/* Twin Embossed Gold Bands (Top) */}
                              <span className="flex w-full flex-col gap-[2px]" aria-hidden="true">
                                <span
                                  className="h-[1.5px] w-full opacity-85"
                                  style={{ backgroundColor: spine.band }}
                                />
                                <span
                                  className="h-[1px] w-full opacity-55"
                                  style={{ backgroundColor: spine.band }}
                                />
                              </span>

                              <span className="my-1.5 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden px-[2px]">
                                <span
                                  className="max-h-full max-w-full overflow-hidden break-words text-center font-serif text-[8.5px] sm:text-[9.5px] font-semibold leading-[1.15] tracking-wide drop-shadow-[0_1px_1px_rgba(0,0,0,0.38)]"
                                  style={{
                                    writingMode: "vertical-rl",
                                    transform: "rotate(180deg)",
                                  }}
                                >
                                  {book.title}
                                </span>
                              </span>

                              {/* Bottom Band + Format Pill */}
                              <span className="flex w-full flex-col items-center gap-[2px]">
                                <span
                                  className="h-[1px] w-full opacity-55"
                                  style={{ backgroundColor: spine.band }}
                                  aria-hidden="true"
                                />
                                <span className="rounded-[2px] bg-black/32 px-1 py-[1px] font-mono text-[7px] font-semibold uppercase tracking-tight">
                                  {book.format}
                                </span>
                              </span>

                              {progress > 0 && (
                                <span
                                  className="absolute bottom-0 left-0 h-[2.5px] bg-[#E5BA68]"
                                  style={{ width: `${progress}%` }}
                                  aria-hidden="true"
                                />
                              )}
                            </span>

                            {/* 3. Right Angled Hardcover Face (Visible ~31deg from Right!) */}
                            <span
                              aria-hidden="true"
                              className="absolute top-[9px] sm:top-[12px] left-[36px] sm:left-[42px] block h-[var(--spine-h)] sm:h-[var(--spine-h-sm)] w-[15px] sm:w-[20px] origin-top-left overflow-hidden rounded-r-[2px] border-y border-r border-black/35"
                              style={{
                                transform: "skewY(-30.96deg)",
                                backgroundColor: spine.side,
                                backgroundImage:
                                  "linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(255,255,255,0.06) 28%, rgba(0,0,0,0.18) 100%)",
                              }}
                            >
                              {book.coverDataUrl && (
                                <img
                                  src={book.coverDataUrl}
                                  alt=""
                                  className="h-full w-full object-cover object-left opacity-45 mix-blend-luminosity"
                                />
                              )}
                              {/* Recessed Panel Gilt Frame on Right Cover */}
                              <span
                                className="pointer-events-none absolute inset-y-2 inset-x-[3px] border border-white/15"
                                style={{ borderColor: `${spine.band}44` }}
                              />
                              {/* Hinge Shadow Crease */}
                              <span className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-black/35" />
                            </span>

                            {/* Pinned Red Silk Ribbon Hanging Over Shelf Lip */}
                            {hasMarkedRibbon && (
                              <span
                                aria-hidden="true"
                                className="absolute -bottom-2.5 left-4 sm:left-5 z-20 h-3.5 w-2 bg-[#B83A3A] shadow-md"
                                style={{
                                  clipPath:
                                    "polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)",
                                }}
                              />
                            )}
                          </>
                        );

                        if (!interactive) {
                          return (
                            <div
                              key={book.id}
                              {...spineProps}
                              className="relative h-[calc(var(--spine-h)+9px)] sm:h-[calc(var(--spine-h-sm)+12px)] w-[51px] sm:w-[62px] shrink-0 cursor-default select-none text-left"
                            >
                              {spineContent}
                            </div>
                          );
                        }

                        return (
                          <button
                            key={book.id}
                            type="button"
                            onClick={() => setPreviewBookId(book.id)}
                            aria-label={`Preview ${book.title}`}
                            {...spineProps}
                            className="book-spine group relative h-[calc(var(--spine-h)+9px)] sm:h-[calc(var(--spine-h-sm)+12px)] w-[51px] sm:w-[62px] shrink-0 text-left hover:!z-30 focus-visible:!z-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                          >
                            {spineContent}
                          </button>
                        );
                      })}

                      {/* Matching 3D Angled Brass-Oak Bookend */}
                      <span
                        aria-hidden="true"
                        className="relative mb-0 ml-0.5 block h-[52px] sm:h-[60px] w-[14px] shrink-0"
                      >
                        <span
                          className="absolute top-0 left-0 h-[4.2px] w-[7px] origin-bottom-left border-t border-white/25 bg-[#C09457]"
                          style={{ transform: "skewX(-59.04deg)" }}
                        />
                        <span
                          className="absolute top-[4.2px] left-0 h-[48px] sm:h-[56px] w-[7px] rounded-bl-[1px] border border-[#3B2614]/75 bg-gradient-to-b from-[#A07A48] via-[#7A5730] to-[#4F351C]"
                        />
                        <span
                          className="absolute top-[4.2px] left-[7px] h-[48px] sm:h-[56px] w-[7px] origin-top-left border-y border-r border-black/35 bg-[#462E18]"
                          style={{ transform: "skewY(-30.96deg)" }}
                        />
                      </span>
                    </div>
                  )}
                </div>

                {/* Solid-Oak Shelf Plank (Deep Lit Upper Plane Supporting 3D Back Corners + Front Lip) */}
                <div className="relative" aria-hidden="true">
                  <div
                    className="h-4 sm:h-5 w-full border-t border-white/20"
                    style={{
                      background:
                        "linear-gradient(180deg, #8B633C 0%, #AE8456 58%, #986E43 100%)",
                    }}
                  />
                  <div
                    className="h-3 sm:h-3.5 w-full border-t border-black/15 shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                    style={{
                      background:
                        "linear-gradient(180deg, #7A5432 0%, #5B3D22 100%)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Solid-Wood Cabinet Plinth Base */}
        <div
          aria-hidden="true"
          className="relative mx-0 h-3.5 sm:h-4 rounded-b-[6px] border-x border-b border-[#342010]/85 shadow-[0_14px_24px_-6px_rgba(0,0,0,0.52)]"
          style={{
            background:
              "linear-gradient(180deg, #6A482A 0%, #4E331B 100%)",
          }}
        >
          <span className="block h-[1px] w-full bg-white/15" />
        </div>

        {caption && (
          <p className="mt-3 text-xs text-[var(--muted)]">{caption}</p>
        )}
      </div>

      {interactive && (
        <BookQuickPreviewDialog
          book={previewBook}
          isGuest={isGuest}
          onClose={() => setPreviewBookId(null)}
          onOpenBook={onOpenBook}
          onDelete={onDelete}
          onToggleFavourite={onToggleFavourite}
          onMoveToFolder={onMoveToFolder}
        />
      )}
    </>
  );
}

interface BookshelfProps {
  books: LibraryBook[];
  view: "shelf" | "grid";
  isGuest: boolean;
  onDelete: (book: LibraryBook) => void;
  onOpenBook?: (bookId: string) => void;
  onToggleFavourite?: (bookId: string) => void;
  onMoveToFolder?: (book: LibraryBook) => void;
}

export function BookshelfSpines({
  books,
  view,
  isGuest,
  onDelete,
  onOpenBook,
  onToggleFavourite,
  onMoveToFolder,
}: BookshelfProps) {
  function openHrefClick(e: React.MouseEvent, bookId: string) {
    if (onOpenBook) {
      e.preventDefault();
      onOpenBook(bookId);
    }
  }

  if (view === "shelf") {
    return (
      <WoodBookcaseShelf
        books={books}
        isGuest={isGuest}
        defaultPerRow={8}
        minShelves={1}
        caption="Click any spine on the oak bookcase to preview its cover and opening page before entering the reader."
        onOpenBook={onOpenBook}
        onDelete={onDelete}
        onToggleFavourite={onToggleFavourite}
        onMoveToFolder={onMoveToFolder}
      />
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {books.map((book) => {
        const spine = getSpineDesign(book.title);
        const progress = book.progressPercent ?? 0;

        return (
          <article
            key={book.id}
            className="hover-lift shadow-classic-card flex flex-col justify-between rounded-[12px] sm:rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-2 sm:p-3"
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
                href={`/dashboard?tab=library&book=${encodeURIComponent(book.id)}`}
                onClick={(e) => openHrefClick(e, book.id)}
                className="relative mt-2 block"
              >
                {book.hasRibbon && book.ribbonMode === "pinned" && (
                  <span
                    aria-label={book.ribbonLabel ? `Ribbon marked: ${book.ribbonLabel}` : "Ribbon marked"}
                    title={book.ribbonLabel ? `Ribbon: ${book.ribbonLabel}` : "Ribbon marked"}
                    className="absolute top-0 right-2.5 z-10 h-5 w-3 bg-[#B83A3A] shadow-sm"
                    style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)" }}
                  />
                )}
                <BookCoverPreview
                  title={book.title}
                  author={book.author}
                  format={book.format}
                  coverDataUrl={book.coverDataUrl}
                />
              </Link>

              <Link
                href={`/dashboard?tab=library&book=${encodeURIComponent(book.id)}`}
                onClick={(e) => openHrefClick(e, book.id)}
                title={book.title}
                className="mt-2 line-clamp-2 font-serif text-[13px] font-semibold leading-snug text-[var(--text)] hover:text-[var(--accent)]"
              >
                {book.title}
              </Link>
              <p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">
                {book.author || "Personal Document"} ·{" "}
                {book.id.startsWith("demo-") ? "Sample book" : formatBytes(book.sizeBytes)}
              </p>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[var(--border)] pt-2">
              <Link
                href={`/dashboard?tab=library&book=${encodeURIComponent(book.id)}`}
                onClick={(e) => openHrefClick(e, book.id)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{progress > 0 || book.hasRibbon ? "Resume" : "Read"}</span>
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
