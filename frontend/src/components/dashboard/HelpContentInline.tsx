"use client";

import { BookOpen, FileCheck2, HelpCircle, Lock, Mail } from "lucide-react";

const LEGAL_ITEMS = [
  {
    icon: Lock,
    title: "Terms of Service",
    body: "Sankalp Reader provides a private study vault for your own documents and reading notes. Your uploaded books and annotations remain yours.",
  },
  {
    icon: FileCheck2,
    title: "Privacy Policy",
    body: "Personal files, highlights, and vocabulary lists are never sold, publicly indexed, shared with advertisers, or used to train AI models.",
  },
  {
    icon: BookOpen,
    title: "Copyright & DMCA",
    body: "Users should only upload materials they hold personal rights or educational permission to store. Contact support@sankalpreader.in for takedown inquiries.",
  },
  {
    icon: Mail,
    title: "Support Contact",
    body: "Reach us directly at support@sankalpreader.in for technical questions, export help, or account recovery assistance.",
  },
];

export function HelpContentInline() {
  return (
    <main className="w-full space-y-6">
      <div className="border-b border-[var(--border)] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Documentation &amp; Policy
        </p>
        <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
          Help &amp; Legal
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Privacy commitments, vault terms, support contact, and study reader shortcuts.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {LEGAL_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.title}
              className="shadow-classic-card hover-lift space-y-2.5 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6"
            >
              <div className="flex items-center gap-2.5 text-[var(--accent)]">
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                  {item.title}
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[var(--muted)]">{item.body}</p>
            </section>
          );
        })}
      </div>

      <section className="shadow-classic-card space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-2 text-[var(--accent)]">
          <HelpCircle className="h-4 w-4" strokeWidth={1.75} />
          <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
            Study Desk Tips
          </h2>
        </div>
        <div className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
            <p className="font-semibold text-[var(--text)]">Four Ink Colours</p>
            <p className="mt-1 text-[var(--muted)]">
              Select any sentence inside a book to categorize highlights as Idea, Quote, Doubt, or
              To-do.
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
            <p className="font-semibold text-[var(--text)]">Instant Focus Mode</p>
            <p className="mt-1 text-[var(--muted)]">
              Click quiet whitespace on the reader page to toggle the reader toolbar off and read
              undistracted.
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
            <p className="font-semibold text-[var(--text)]">Portability Anytime</p>
            <p className="mt-1 text-[var(--muted)]">
              Export all notes anytime to Obsidian Markdown, Notion CSV, Anki TSV, or clean PDF.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
