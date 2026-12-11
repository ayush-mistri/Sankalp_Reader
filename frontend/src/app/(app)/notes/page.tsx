"use client";

import Link from "next/link";
import { ArrowLeft, Download, Search, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { QuoteCardStudio } from "@/components/notes/QuoteCardStudio";
import { apiFetch, refreshSession } from "@/lib/api";

interface NoteLibraryItem {
  id: string;
  bookId: string;
  bookTitle: string;
  inkType: "idea" | "quote" | "doubt" | "todo";
  pageNumber: number;
  selectedText: string;
  noteContent?: string | null;
  createdAtUtc: string;
}

const SAMPLE_NOTES: NoteLibraryItem[] = [
  {
    id: "n1",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    inkType: "idea",
    pageNumber: 12,
    selectedText: "Good notes are not an archive of what you passively read; they are the raw material for thinking.",
    noteContent: "Core principle: write notes for future thinking, not just storage.",
    createdAtUtc: new Date().toISOString(),
  },
  {
    id: "n2",
    bookId: "demo-2",
    bookTitle: "Meditations",
    inkType: "quote",
    pageNumber: 4,
    selectedText: "You have power over your mind—not outside events. Realize this, and you will find strength.",
    noteContent: "Remind myself before checking the news.",
    createdAtUtc: new Date().toISOString(),
  },
  {
    id: "n3",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    inkType: "todo",
    pageNumber: 28,
    selectedText: "Review a handful of your own highlights each morning",
    createdAtUtc: new Date().toISOString(),
  },
];

export default function NotesPage() {
  const [notes, setNotes] = useState<NoteLibraryItem[]>(SAMPLE_NOTES);
  const [isGuest, setIsGuest] = useState(true);
  const [query, setQuery] = useState("");
  const [inkFilter, setInkFilter] = useState<string>("all");
  const [quoteCard, setQuoteCard] = useState<NoteLibraryItem | null>(null);

  useEffect(() => {
    let active = true;
    refreshSession().then(async (session) => {
      if (!active || !session) return;
      setIsGuest(false);
      try {
        const data = await apiFetch<NoteLibraryItem[]>("/api/notes");
        if (active && data.length > 0) setNotes(data);
      } catch {
        // Keep sample notes if none yet
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (inkFilter !== "all" && n.inkType !== inkFilter) return false;
      if (!q) return true;
      return (
        n.selectedText.toLowerCase().includes(q) ||
        n.bookTitle.toLowerCase().includes(q) ||
        (n.noteContent && n.noteContent.toLowerCase().includes(q))
      );
    });
  }, [notes, query, inkFilter]);

  function handleExportMarkdown() {
    if (!isGuest) {
      window.open("/api/notes/export/markdown", "_blank");
      return;
    }
    const md = filtered
      .map(
        (n) =>
          `## ${n.bookTitle}\n- **[${n.inkType.toUpperCase()}]** (p. ${n.pageNumber}) > ${n.selectedText}${
            n.noteContent ? `\n  - *Note:* ${n.noteContent}` : ""
          }\n`
      )
      .join("\n");
    const blob = new Blob([`# Sankalp Reader — Notes\n\n${md}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sankalp-notes.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportAnki() {
    const tsv = filtered
      .map((n) => `${n.bookTitle} (p. ${n.pageNumber})\t${n.selectedText}${n.noteContent ? ` — ${n.noteContent}` : ""}`)
      .join("\n");
    const blob = new Blob([tsv], { type: "text/tab-separated-values" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sankalp-anki.tsv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportNotionCsv() {
    const rows = [
      "Book,Type,Page,Highlight,Note",
      ...filtered.map(
        (n) =>
          `"${n.bookTitle.replace(/"/g, '""')}","${n.inkType}",${n.pageNumber},"${n.selectedText.replace(/"/g, '""')}","${(n.noteContent || "").replace(/"/g, '""')}"`
      ),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sankalp-notion.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F3D2A]">
      <header className="sticky top-0 z-40 h-16 border-b border-[#D3E8DA] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full w-[80%] max-w-[1680px] items-center justify-between max-[860px]:w-full max-[860px]:px-5">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            Back
          </Link>
          <span className="font-serif text-lg font-semibold">Notes Library</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportAnki}
              className="hidden sm:inline-flex min-h-[40px] items-center rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
            >
              Anki .tsv
            </button>
            <button
              type="button"
              onClick={handleExportNotionCsv}
              className="hidden sm:inline-flex min-h-[40px] items-center rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
            >
              Notion .csv
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#14804A] px-3.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={2} />
              Export .md
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-[80%] max-w-[1680px] py-6 space-y-5 max-[860px]:w-full max-[860px]:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2 rounded-[12px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 min-h-[44px]">
            <Search className="h-4 w-4 text-[#3F6B55]" strokeWidth={1.75} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search highlights and notes across all books..."
              className="w-full bg-transparent text-sm text-[#0F3D2A] placeholder:text-[#3F6B55] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["all", "idea", "quote", "doubt", "todo"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setInkFilter(t)}
                className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold capitalize ${
                  inkFilter === t
                    ? "border-[#14804A] bg-[#14804A] text-[#FFFFFF]"
                    : "border-[#D3E8DA] bg-[#FFFFFF] text-[#3F6B55]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-[16px] border border-[#D3E8DA] bg-[#F3FAF5] p-5"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#3F6B55]">
                <span className="font-semibold uppercase tracking-wider text-[#14804A]">
                  {item.inkType}
                </span>
                <Link
                  href={`/reader/${item.bookId}`}
                  className="font-medium hover:underline"
                >
                  {item.bookTitle} · p. {item.pageNumber}
                </Link>
              </div>
              <p className="mt-2 font-serif text-base text-[#0F3D2A]">
                &ldquo;{item.selectedText}&rdquo;
              </p>
              {item.noteContent && (
                <p className="mt-2 border-t border-[#D3E8DA] pt-2 text-xs text-[#3F6B55]">
                  {item.noteContent}
                </p>
              )}
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setQuoteCard(item)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] border border-[#D3E8DA] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Quote Card
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>

      {quoteCard && (
        <QuoteCardStudio
          text={quoteCard.selectedText}
          bookTitle={quoteCard.bookTitle}
          onClose={() => setQuoteCard(null)}
        />
      )}
    </div>
  );
}
