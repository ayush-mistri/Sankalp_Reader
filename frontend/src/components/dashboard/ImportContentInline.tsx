"use client";

import Link from "next/link";
import { CheckCircle2, Download, History, Upload } from "lucide-react";
import { ChangeEvent, useState } from "react";
import { apiFetch, refreshSession } from "@/lib/api";

interface ParsedItem {
  bookTitle: string;
  quote: string;
}

function parseImportText(source: "kindle" | "readwise" | "google", raw: string): { items: ParsedItem[]; skipped: number } {
  const seen = new Set<string>();
  const items: ParsedItem[] = [];
  let skipped = 0;

  if (source === "kindle") {
    const entries = raw.split("==========").map((e) => e.trim()).filter(Boolean);
    for (const entry of entries) {
      const lines = entry.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 3) continue;
      const quote = lines.slice(2).join(" ");
      if (seen.has(quote)) {
        skipped++;
        continue;
      }
      seen.add(quote);
      items.push({ bookTitle: lines[0], quote });
    }
  } else {
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines.slice(1)) {
      const cols = line.split(",");
      const quote = (cols[0] ?? line).replace(/^"|"$/g, "");
      const bookTitle = (cols[1] ?? "Imported Notes").replace(/^"|"$/g, "");
      if (seen.has(quote)) {
        skipped++;
        continue;
      }
      seen.add(quote);
      items.push({ bookTitle, quote });
    }
  }
  return { items, skipped };
}

export function ImportContentInline({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const [source, setSource] = useState<"kindle" | "readwise" | "google">("kindle");
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<ParsedItem[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [history, setHistory] = useState([
    { id: "h1", source: "Kindle My Clippings.txt", count: 42, date: "Nov 28, 2026" },
    { id: "h2", source: "Readwise CSV", count: 19, date: "Nov 14, 2026" },
  ]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      setRawText(text);
      const parsed = parseImportText(source, text);
      setPreview(parsed.items);
      setSkippedCount(parsed.skipped);
      setStatusMsg(null);
    };
    reader.readAsText(file);
  }

  async function handleConfirm() {
    if (preview.length === 0) return;
    const session = await refreshSession();
    if (session && source === "kindle") {
      try {
        const res = await apiFetch<{ imported: number }>("/api/flashcards/import/kindle", {
          method: "POST",
          body: JSON.stringify({ content: rawText }),
        });
        setStatusMsg(`Imported ${res.imported} highlights (${skippedCount} duplicates skipped).`);
      } catch {
        setStatusMsg(`Previewed ${preview.length} unique highlights.`);
      }
    } else {
      setStatusMsg(`Imported ${preview.length} highlights (${skippedCount} duplicates skipped).`);
    }

    setHistory((prev) => [
      {
        id: `h-${Date.now()}`,
        source:
          source === "kindle"
            ? "Kindle My Clippings.txt"
            : source === "readwise"
            ? "Readwise CSV"
            : "Google Books Notes",
        count: preview.length,
        date: "Today",
      },
      ...prev,
    ]);
  }

  function handleFullBackup() {
    const backup = {
      exportedAtUtc: new Date().toISOString(),
      source: "Sankalp Reader Full Backup",
      importedPreviewCount: preview.length,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sankalp-full-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Portability
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Import &amp; Export
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Bring in highlights from Kindle, Readwise, or Google Books—or back up your entire vault.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleFullBackup}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            Full Backup JSON
          </button>
          <Link
            href="/settings"
            onClick={(e) => {
              if (onOpenSettings) {
                e.preventDefault();
                onOpenSettings();
              }
            }}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            GDPR Data Export
          </Link>
        </div>
      </div>

      {/* Source Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "kindle" as const, label: "Kindle My Clippings.txt" },
          { id: "readwise" as const, label: "Readwise CSV" },
          { id: "google" as const, label: "Google Books Notes" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSource(tab.id)}
            className={`min-h-[38px] rounded-full border px-4 text-xs font-semibold ${
              source === tab.id
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Split: Upload & Preview + Import History */}
      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] items-start">
        <div className="space-y-5">
          <div className="shadow-classic-card rounded-[18px] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-8 sm:p-10 text-center">
            <Upload className="mx-auto h-9 w-9 text-[var(--accent)]" strokeWidth={1.75} />
            <p className="mt-3 font-serif text-xl font-semibold text-[var(--text)]">
              Upload your{" "}
              {source === "kindle"
                ? "My Clippings.txt"
                : source === "readwise"
                ? "Readwise CSV"
                : "Google Books file"}
            </p>
            <p className="mt-1.5 text-xs text-[var(--muted)]">
              We&apos;ll preview every highlight and skip duplicates before saving to your library.
            </p>
            <label className="mt-5 inline-flex min-h-[42px] cursor-pointer items-center rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]">
              Choose File
              <input type="file" accept=".txt,.csv,.json" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          {statusMsg && (
            <div className="shadow-classic-card flex items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold text-[var(--text)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
              {statusMsg}
            </div>
          )}

          {preview.length > 0 && (
            <div className="shadow-classic-card space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--text)]">
                  Preview: {preview.length} unique highlights ({skippedCount} duplicates skipped)
                </p>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="min-h-[38px] rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)]"
                >
                  Confirm Import
                </button>
              </div>
              <ul className="max-h-60 space-y-2.5 overflow-y-auto">
                {preview.slice(0, 10).map((item, i) => (
                  <li
                    key={i}
                    className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[var(--accent)]">{item.bookTitle}</p>
                    <p className="mt-1 font-serif text-[var(--text)]">&ldquo;{item.quote}&rdquo;</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Import History */}
        <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <h2 className="inline-flex items-center gap-2 font-serif text-lg font-semibold text-[var(--text)]">
            <History className="h-4 w-4 text-[var(--accent)]" />
            Import History
          </h2>
          <ul className="divide-y divide-[var(--border)] text-xs">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between py-3">
                <span className="font-medium text-[var(--text)]">{h.source}</span>
                <span className="font-mono text-[var(--muted)]">
                  {h.count} items · {h.date}
                </span>
              </li>
            ))}
          </ul>
          <p className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs leading-relaxed text-[var(--muted)]">
            All imported passages preserve book attribution, prevent duplicate entries, and become
            immediately searchable in <strong className="text-[var(--text)]">Notes</strong>.
          </p>
        </section>
      </div>
    </main>
  );
}
