"use client";

import Link from "next/link";
import { Download, Edit3, Layers, Link2, Search, Share2, Tag, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { QuoteCardStudio } from "@/components/notes/QuoteCardStudio";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

interface NoteEntry {
  id: string;
  bookId: string;
  bookTitle: string;
  inkType: "idea" | "quote" | "doubt" | "todo";
  pageNumber: number;
  selectedText: string;
  noteContent: string;
  tags: string[];
  linkedIds: string[];
}

const INITIAL_NOTES: NoteEntry[] = [
  {
    id: "n1",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    inkType: "idea",
    pageNumber: 12,
    selectedText:
      "Good notes are not an archive of what you passively read; they are the raw material for thinking.",
    noteContent: "Core principle: write notes for future thinking, not just storage.",
    tags: ["writing", "learning"],
    linkedIds: ["n3"],
  },
  {
    id: "n2",
    bookId: "demo-2",
    bookTitle: "Meditations",
    inkType: "quote",
    pageNumber: 4,
    selectedText:
      "You have power over your mind—not outside events. Realize this, and you will find strength.",
    noteContent: "Remind myself before checking the news.",
    tags: ["stoicism", "focus"],
    linkedIds: [],
  },
  {
    id: "n3",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    inkType: "todo",
    pageNumber: 28,
    selectedText: "Review a handful of your own highlights each morning",
    noteContent: "Paired with daily 5-minute revision.",
    tags: ["habit"],
    linkedIds: ["n1"],
  },
  {
    id: "n4",
    bookId: "demo-3",
    bookTitle: "Thinking in Systems",
    inkType: "doubt",
    pageNumber: 45,
    selectedText: "Delays in feedback loops often cause oscillation when corrections are too aggressive.",
    noteContent: "Check example on supply chains vs learning schedules.",
    tags: ["systems"],
    linkedIds: [],
  },
];

export function NotesContentInline({ onOpenBook }: { onOpenBook?: (bookId: string) => void }) {
  const [notes, setNotes] = useState<NoteEntry[]>(INITIAL_NOTES);
  const [query, setQuery] = useState("");
  const [inkFilter, setInkFilter] = useState<string>("all");
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [selectedNoteId, setSelectedNoteId] = useState<string>("n1");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [quoteCard, setQuoteCard] = useState<NoteEntry | null>(null);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<NoteEntry | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const books = useMemo(
    () => ["all", ...Array.from(new Set(notes.map((n) => n.bookTitle)))],
    [notes]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (inkFilter !== "all" && n.inkType !== inkFilter) return false;
      if (bookFilter !== "all" && n.bookTitle !== bookFilter) return false;
      if (!q) return true;
      return (
        n.selectedText.toLowerCase().includes(q) ||
        n.noteContent.toLowerCase().includes(q) ||
        n.bookTitle.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, query, inkFilter, bookFilter]);

  const activeNote = notes.find((n) => n.id === selectedNoteId) ?? filtered[0] ?? null;
  const backlinks = activeNote
    ? notes.filter((n) => activeNote.linkedIds.includes(n.id) || n.linkedIds.includes(activeNote.id))
    : [];

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  }

  function handleSaveEdit(id: string) {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, noteContent: editDraft } : n)));
    setEditingId(null);
    notify("Note updated");
  }

  function handleDeleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    notify("Note deleted");
  }

  function handleAddTag(id: string) {
    const tag = window.prompt("Add tag (e.g. exam, key-term):");
    if (!tag?.trim()) return;
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, tags: Array.from(new Set([...n.tags, tag.trim().toLowerCase()])) } : n
      )
    );
  }

  function exportFile(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="w-full space-y-6">
      {/* Header + Export Menu */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Knowledge Index
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Notes &amp; Highlights
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Search, tag, link, and export everything you saved across every book.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportFile(
                "sankalp-obsidian.md",
                filtered
                  .map(
                    (n) =>
                      `## [[${n.bookTitle}]] (p. ${n.pageNumber})\n> ${n.selectedText}\n\n${n.noteContent}\nTags: ${n.tags
                        .map((t) => `#${t}`)
                        .join(" ")}\n`
                  )
                  .join("\n---\n"),
                "text/markdown"
              )
            }
            className="min-h-[40px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            Obsidian .md
          </button>
          <button
            type="button"
            onClick={() =>
              exportFile(
                "sankalp-notion.csv",
                [
                  "Book,Type,Page,Highlight,Note,Tags",
                  ...filtered.map(
                    (n) =>
                      `"${n.bookTitle}","${n.inkType}",${n.pageNumber},"${n.selectedText.replace(
                        /"/g,
                        '""'
                      )}","${n.noteContent.replace(/"/g, '""')}","${n.tags.join(", ")}"`
                  ),
                ].join("\n"),
                "text/csv"
              )
            }
            className="min-h-[40px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            Notion .csv
          </button>
          <button
            type="button"
            onClick={() =>
              exportFile(
                "sankalp-anki.tsv",
                filtered
                  .map((n) => `${n.bookTitle} (p. ${n.pageNumber})\t${n.selectedText} — ${n.noteContent}`)
                  .join("\n"),
                "text/tab-separated-values"
              )
            }
            className="min-h-[40px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            Anki .tsv
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="shadow-classic-card inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="shadow-classic-card flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search highlights, notes, or #tags..."
            className="min-h-[40px] w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] py-2 pl-10 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by book"
          value={bookFilter}
          onChange={(e) => setBookFilter(e.target.value)}
          className="min-h-[40px] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        >
          {books.map((b) => (
            <option key={b} value={b}>
              {b === "all" ? "All Books" : b}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-1.5">
          {["all", "idea", "quote", "doubt", "todo"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setInkFilter(t)}
              className={`min-h-[36px] rounded-full border px-3.5 text-xs font-semibold capitalize ${
                inkFilter === t
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Notes List + Backlinks Panel */}
      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr] items-start">
        <div className="space-y-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              onClick={() => setSelectedNoteId(item.id)}
              className={`hover-lift shadow-classic-card cursor-pointer rounded-[16px] border p-5 ${
                activeNote?.id === item.id
                  ? "border-[var(--accent)] bg-[var(--surface)]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 font-semibold uppercase tracking-wider text-[var(--accent)]">
                  {item.inkType}
                </span>
                <Link
                  href={`/reader/${item.bookId}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenBook) {
                      e.preventDefault();
                      onOpenBook(item.bookId);
                    }
                  }}
                  className="font-medium text-[var(--muted)] hover:text-[var(--accent)] hover:underline"
                >
                  {item.bookTitle} · p. {item.pageNumber}
                </Link>
              </div>

              <p className="mt-3 font-serif text-[17px] leading-relaxed text-[var(--text)]">
                &ldquo;{item.selectedText}&rdquo;
              </p>

              {editingId === item.id ? (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    className="flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveEdit(item.id)}
                    className="rounded-[8px] bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    Save
                  </button>
                </div>
              ) : (
                item.noteContent && (
                  <p className="mt-3 border-t border-[var(--border)] pt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                    {item.noteContent}
                  </p>
                )
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {item.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]"
                    >
                      #{t}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddTag(item.id);
                    }}
                    title="Add tag"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Tag className="h-3 w-3 text-[var(--accent)]" />
                    Tag
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      notify("Created flashcard from highlight");
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Layers className="h-3 w-3 text-[var(--accent)]" />
                    Card
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQuoteCard(item);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Share2 className="h-3 w-3 text-[var(--accent)]" />
                    Quote Card
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingId(item.id);
                      setEditDraft(item.noteContent);
                    }}
                    aria-label="Edit note"
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingDeleteNote(item);
                    }}
                    aria-label="Delete note"
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--danger-text)] hover:border-[var(--danger-border)]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Backlinks Panel */}
        <aside className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 lg:sticky lg:top-6">
          <div className="flex items-center gap-2 text-[var(--accent)]">
            <Link2 className="h-4 w-4" />
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">Backlinks</h2>
          </div>

          {activeNote ? (
            <>
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                Notes connected to{" "}
                <span className="font-semibold text-[var(--text)]">{activeNote.bookTitle}</span> (p.{" "}
                {activeNote.pageNumber}):
              </p>
              {backlinks.length === 0 ? (
                <p className="rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs text-[var(--muted)]">
                  No linked notes yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {backlinks.map((bl) => (
                    <li
                      key={bl.id}
                      onClick={() => setSelectedNoteId(bl.id)}
                      className="cursor-pointer rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 hover:border-[var(--accent)]"
                    >
                      <p className="text-[11px] font-semibold text-[var(--accent)]">
                        {bl.bookTitle} · p. {bl.pageNumber}
                      </p>
                      <p className="mt-1 font-serif text-xs text-[var(--text)] line-clamp-2">
                        &ldquo;{bl.selectedText}&rdquo;
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : null}
        </aside>
      </div>

      {quoteCard && (
        <QuoteCardStudio
          text={quoteCard.selectedText}
          bookTitle={quoteCard.bookTitle}
          onClose={() => setQuoteCard(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteNote)}
        title="Delete highlight note?"
        description={
          pendingDeleteNote
            ? `Remove this ${pendingDeleteNote.inkType} note from "${pendingDeleteNote.bookTitle}"?`
            : ""
        }
        confirmLabel="Delete note"
        onCancel={() => setPendingDeleteNote(null)}
        onConfirm={() => {
          if (pendingDeleteNote) {
            handleDeleteNote(pendingDeleteNote.id);
          }
          setPendingDeleteNote(null);
        }}
      />

      {toast && (
        <div className="shadow-classic-hero fixed bottom-5 right-5 z-50 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold text-[var(--text)]">
          {toast}
        </div>
      )}
    </main>
  );
}
