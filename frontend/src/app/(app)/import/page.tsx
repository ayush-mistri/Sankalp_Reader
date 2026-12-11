"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, Upload } from "lucide-react";
import { ChangeEvent, useState } from "react";
import { apiFetch, refreshSession } from "@/lib/api";

interface ParsedClipping {
  bookTitle: string;
  quote: string;
}

function parseKindleClippings(raw: string): ParsedClipping[] {
  const seen = new Set<string>();
  const results: ParsedClipping[] = [];
  const entries = raw.split("==========").map((e) => e.trim()).filter(Boolean);

  for (const entry of entries) {
    const lines = entry.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 3) continue;
    const bookTitle = lines[0];
    const quote = lines.slice(2).join(" ");
    if (!quote || seen.has(quote)) continue;
    seen.add(quote);
    results.push({ bookTitle, quote });
  }
  return results;
}

export default function ImportPage() {
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<ParsedClipping[]>([]);
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      setRawText(text);
      setPreview(parseKindleClippings(text));
      setResultMsg(null);
      setError(null);
    };
    reader.readAsText(file);
  }

  async function handleConfirmImport() {
    if (!rawText) return;
    setImporting(true);
    setError(null);
    try {
      const session = await refreshSession();
      if (!session) {
        setResultMsg(`Previewed ${preview.length} unique highlights. Sign in to save them to your vault.`);
        return;
      }
      const res = await apiFetch<{ imported: number }>("/api/flashcards/import/kindle", {
        method: "POST",
        body: JSON.stringify({ content: rawText }),
      });
      setResultMsg(`Imported ${res.imported} highlights into your flashcards.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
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
          <span className="font-serif text-lg font-semibold">Import Highlights</span>
          <div className="w-16" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8 space-y-6">
        <div className="rounded-[20px] border-2 border-dashed border-[#D3E8DA] bg-[#F3FAF5] p-8 text-center">
          <Upload className="mx-auto h-8 w-8 text-[#14804A]" strokeWidth={1.75} />
          <h1 className="mt-3 font-serif text-2xl font-semibold">
            Import Kindle My Clippings.txt
          </h1>
          <p className="mt-1 text-sm text-[#3F6B55]">
            Preview your highlights and skip duplicates before saving.
          </p>
          <label className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center rounded-[12px] bg-[#14804A] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]">
            Choose My Clippings.txt
            <input type="file" accept=".txt,.csv" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        {resultMsg && (
          <div className="flex items-center gap-2 rounded-[12px] border border-[#D3E8DA] bg-[#F3FAF5] px-4 py-3 text-sm font-medium text-[#0F3D2A]">
            <CheckCircle2 className="h-4 w-4 text-[#14804A]" />
            {resultMsg}
          </div>
        )}
        {error && (
          <p className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {preview.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#0F3D2A]">
                Preview ({preview.length} unique highlights)
              </p>
              <button
                type="button"
                disabled={importing}
                onClick={handleConfirmImport}
                className="inline-flex min-h-[40px] items-center rounded-[10px] bg-[#14804A] px-4 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0F6B40] disabled:opacity-50"
              >
                {importing ? "Importing..." : "Confirm Import"}
              </button>
            </div>

            <ul className="space-y-2.5">
              {preview.slice(0, 15).map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-[12px] border border-[#D3E8DA] bg-[#FFFFFF] p-4"
                >
                  <p className="text-xs font-semibold text-[#14804A]">{item.bookTitle}</p>
                  <p className="mt-1 font-serif text-sm text-[#0F3D2A]">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
