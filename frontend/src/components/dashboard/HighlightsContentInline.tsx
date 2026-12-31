"use client";

import { BookOpen, ChevronDown, Download, Highlighter, Loader2, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api";
import { downloadHighlightsPdf } from "@/lib/exportHighlightsPdf";
import { useAuthSession } from "@/lib/useAuthSession";
import {
  getBookHighlights,
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  saveBookHighlights,
  subscribeLibrary,
  type StoredLibraryBook,
} from "@/lib/localBookStore";
import type { InkType, PdfHighlightRect, ReaderHighlight } from "@/components/reader/readerUtils";

interface HighlightsContentInlineProps {
  onOpenBook: (bookId: string) => void;
}

interface BookHighlightGroup {
  bookId: string;
  title: string;
  author: string;
  format: string;
  highlights: ReaderHighlight[];
}

function toSafeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "highlights"
  );
}

export function HighlightsContentInline({ onOpenBook }: HighlightsContentInlineProps) {
  const { user } = useAuthSession();
  const { books } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const [query, setQuery] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<string>("all");
  const [bookFilterOpen, setBookFilterOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{
    groups: BookHighlightGroup[];
    title: string;
    filename: string;
  } | null>(null);

  // Sync fresh highlights from backend for cloud books so the tab always reflects DB state
  useEffect(() => {
    if (!user?.id || user.isAdmin) return;
    const cloudBooks = (books as StoredLibraryBook[]).filter(
      (b) => !b.id.startsWith("demo-") && !b.id.startsWith("local-")
    );
    if (cloudBooks.length === 0) return;

    let active = true;
    Promise.resolve().then(() => {
      if (active) setSyncingCloud(true);
    });

    Promise.all(
      cloudBooks.map(async (book) => {
        try {
          const res = await apiFetch<{
            highlights?: Array<{
              id: string;
              inkType: string;
              pageNumber: number;
              selectedText: string;
              anchorJson?: string | null;
            }>;
          }>(`/api/reader/${book.id}/highlights`);
          const mapped: ReaderHighlight[] = (res.highlights ?? []).map((row) => {
            let parsedAnchor: {
              paragraphIndex?: number;
              colorHex?: string;
              note?: string;
              isFlashcard?: boolean;
              pdfRects?: PdfHighlightRect[];
            } = {};
            if (row.anchorJson) {
              try {
                parsedAnchor = JSON.parse(row.anchorJson);
              } catch {
                // Ignore malformed anchor JSON
              }
            }
            const ink: InkType =
              row.inkType === "quote" || row.inkType === "doubt" || row.inkType === "todo"
                ? row.inkType
                : "idea";
            return {
              id: row.id,
              paragraphIndex:
                typeof parsedAnchor.paragraphIndex === "number"
                  ? parsedAnchor.paragraphIndex
                  : row.pageNumber,
              text: row.selectedText,
              ink,
              colorHex: parsedAnchor.colorHex,
              note: parsedAnchor.note,
              isFlashcard: Boolean(parsedAnchor.isFlashcard),
              pdfRects: parsedAnchor.pdfRects,
            };
          });
          saveBookHighlights(book.id, mapped);
        } catch {
          // Keep locally cached highlights if offline or request fails
        }
      })
    ).finally(() => {
      if (active) {
        setSyncingCloud(false);
        setRevision((r) => r + 1);
      }
    });

    return () => {
      active = false;
    };
  }, [books, user?.id, user?.isAdmin]);

  const groups = useMemo<BookHighlightGroup[]>(() => {
    void revision;
    const seenIds = new Set<string>();
    const out: BookHighlightGroup[] = [];

    for (const b of books as StoredLibraryBook[]) {
      if (seenIds.has(b.id)) continue;
      seenIds.add(b.id);
      const list = getBookHighlights(b.id, []);
      if (list.length > 0) {
        out.push({
          bookId: b.id,
          title: b.title,
          author: b.author || "Uploaded Book",
          format: b.format || "txt",
          highlights: list,
        });
      }
    }

    return out;
  }, [books, revision]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .filter((g) => selectedBookId === "all" || g.bookId === selectedBookId)
      .map((g) => {
        if (!q) return g;
        const titleMatches =
          g.title.toLowerCase().includes(q) || g.author.toLowerCase().includes(q);
        if (titleMatches) return g;
        return {
          ...g,
          highlights: g.highlights.filter(
            (h) =>
              h.text.toLowerCase().includes(q) ||
              (h.note ?? "").toLowerCase().includes(q)
          ),
        };
      })
      .filter((g) => g.highlights.length > 0);
  }, [groups, query, selectedBookId]);

  const totalHighlights = useMemo(
    () => groups.reduce((sum, g) => sum + g.highlights.length, 0),
    [groups]
  );

  function handleExportAllPdf() {
    if (filteredGroups.length === 0) return;
    setPdfPreview({
      groups: filteredGroups,
      title: "Sankalp Reader · Highlights & Notes",
      filename: "sankalp-highlights.pdf",
    });
  }

  function handleExportBookPdf(group: BookHighlightGroup) {
    setPdfPreview({
      groups: [group],
      title: `${group.title} · Highlights`,
      filename: `${toSafeFilename(group.title)}-highlights.pdf`,
    });
  }

  function handleDeleteHighlight(bookId: string, highlightId: string) {
    const existing = getBookHighlights(bookId);
    const next = existing.filter((h) => h.id !== highlightId);
    saveBookHighlights(bookId, next);
    setRevision((r) => r + 1);

    const isCloud = !bookId.startsWith("demo-") && !bookId.startsWith("local-");
    if (isCloud && user && !user.isAdmin && !highlightId.startsWith("hl-")) {
      apiFetch(`/api/reader/${bookId}/highlights/${highlightId}`, {
        method: "DELETE",
      }).catch(() => {});
    }
  }

  return (
    <main className="w-full space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4 sm:pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Your Notes &amp; Excerpts
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="font-serif text-[26px] sm:text-[32px] font-semibold leading-tight text-[var(--text)]">
              Highlights ({totalHighlights})
            </h1>
            {syncingCloud && (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            )}
          </div>
          <p className="mt-1 text-[13px] sm:text-[14px] text-[var(--muted)]">
            All your saved highlights organized by book. Export anytime with zero lock-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredGroups.length === 0}
            onClick={handleExportAllPdf}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {groups.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search highlights, notes, or book title..."
              className="h-10 w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div className="relative sm:w-64">
            <button
              type="button"
              onClick={() => setBookFilterOpen((v) => !v)}
              aria-expanded={bookFilterOpen}
              aria-label="Filter by book"
              className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:text-sm font-medium text-[var(--text)] hover:border-[var(--accent)] focus:border-[var(--accent)] focus:outline-none"
            >
              <span className="truncate">
                {selectedBookId === "all"
                  ? `All books (${groups.length})`
                  : groups.find((g) => g.bookId === selectedBookId)?.title ?? "All books"}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" />
            </button>

            {bookFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setBookFilterOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="listbox"
                  aria-label="Select book"
                  className="absolute right-0 top-full z-40 mt-1.5 max-h-64 w-full min-w-[220px] overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-lift)]"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedBookId === "all"}
                    onClick={() => {
                      setSelectedBookId("all");
                      setBookFilterOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition-colors ${
                      selectedBookId === "all"
                        ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                        : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    <span className="truncate">All books</span>
                    <span className="shrink-0 font-mono text-[10px] opacity-80">
                      {groups.length}
                    </span>
                  </button>
                  {groups.map((g) => (
                    <button
                      key={g.bookId}
                      type="button"
                      role="option"
                      aria-selected={selectedBookId === g.bookId}
                      onClick={() => {
                        setSelectedBookId(g.bookId);
                        setBookFilterOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition-colors ${
                        selectedBookId === g.bookId
                          ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                          : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                      }`}
                    >
                      <span className="truncate">{g.title}</span>
                      <span className="shrink-0 font-mono text-[10px] opacity-80">
                        {g.highlights.length}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {filteredGroups.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--accent)]">
            <Highlighter className="h-5 w-5" />
          </div>
          <h2 className="mt-3 font-serif text-lg font-semibold text-[var(--text)]">
            {groups.length === 0 ? "No highlights yet" : "No matching highlights"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm text-[var(--muted)]">
            {groups.length === 0
              ? "Select any text inside a PDF, EPUB, or TXT book and tap Highlight — all your excerpts will appear here grouped by book."
              : "Try clearing your search filter or choosing another book."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((group) => (
            <section
              key={group.bookId}
              className="shadow-classic-card rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 sm:px-4 sm:py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]/80 pb-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <h2 className="truncate font-serif text-sm sm:text-base font-semibold text-[var(--text)]">
                    {group.title}
                  </h2>
                  <span className="shrink-0 font-mono text-[10px] font-medium text-[var(--muted)]">
                    ({group.highlights.length}) · {group.format.toUpperCase()}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportBookPdf(group)}
                    className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Download className="h-3 w-3 text-[var(--accent)]" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenBook(group.bookId)}
                    className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-[7px] bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                  >
                    <BookOpen className="h-3 w-3" />
                    <span>Open</span>
                  </button>
                </div>
              </div>

              <ul className="mt-1 divide-y divide-[var(--border)]/45">
                {group.highlights.map((hl) => (
                  <li
                    key={hl.id}
                    className="flex items-start justify-between gap-2 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-serif text-[13px] leading-snug text-[var(--text)]">
                        <span
                          className="mr-1.5 inline-block h-2 w-2 rounded-full border border-black/20 align-middle"
                          style={{ backgroundColor: hl.colorHex ?? "#FDE047" }}
                          aria-hidden="true"
                        />
                        <span className="mr-1.5 font-mono text-[10px] font-medium text-[var(--muted)]">
                          {group.format === "pdf"
                            ? `P.${Math.max(1, hl.paragraphIndex)}`
                            : `S.${hl.paragraphIndex + 1}`}
                        </span>
                        &ldquo;{hl.text}&rdquo;
                      </p>
                      {hl.note && (
                        <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                          Note: {hl.note}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteHighlight(group.bookId, hl.id)}
                      aria-label="Delete highlight"
                      title="Delete highlight"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {pdfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Download highlights PDF"
          onClick={() => setPdfPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="dialog-enter shadow-classic-hero w-full max-w-md rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
                  Export Highlights
                </p>
                <h2 className="mt-1 truncate font-serif text-xl font-semibold text-[var(--text)]">
                  {pdfPreview.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPdfPreview(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Ready to download{" "}
              <strong className="text-[var(--text)]">
                {pdfPreview.groups.reduce((s, g) => s + g.highlights.length, 0)} highlights
              </strong>{" "}
              across{" "}
              <strong className="text-[var(--text)]">
                {pdfPreview.groups.length}{" "}
                {pdfPreview.groups.length === 1 ? "book" : "books"}
              </strong>{" "}
              as <span className="font-mono text-xs text-[var(--text)]">{pdfPreview.filename}</span>.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPdfPreview(null)}
                className="inline-flex min-h-[38px] cursor-pointer items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadHighlightsPdf(
                    pdfPreview.groups,
                    pdfPreview.title,
                    pdfPreview.filename
                  );
                  setPdfPreview(null);
                }}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
