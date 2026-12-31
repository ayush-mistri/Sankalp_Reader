"use client";

import Link from "next/link";
import {
  BookOpen,
  Bookmark,
  FileCheck2,
  Flame,
  HelpCircle,
  Highlighter,
  Layers,
  Lightbulb,
  Lock,
  Mail,
  Search,
  ShieldAlert,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { SuggestionDialog } from "@/components/support/SuggestionDialog";

const SUPPORT_EMAIL = "sankalpreader03@gmail.com";

const LEGAL_ITEMS = [
  {
    icon: Lock,
    title: "Terms of Service",
    badge: "Agreement",
    body: "Sankalp Reader provides a private reading desk for your own PDF, EPUB, and TXT documents (50 MB Free vault, up to 20 MB per file). Your uploaded books and highlights always remain yours.",
    href: "/terms",
    linkLabel: "Read full Terms of Service",
  },
  {
    icon: FileCheck2,
    title: "Privacy Policy",
    badge: "Data Protection",
    body: "Your private books, highlights, Silk Ribbons, and reading statistics are isolated to your account—never sold, publicly indexed, shown with ads, or used to train AI models.",
    href: "/privacy",
    linkLabel: "Read full Privacy Policy",
  },
  {
    icon: BookOpen,
    title: "Copyright & DMCA",
    badge: "Compliance",
    body: `Only upload documents for which you hold ownership, a valid license, or personal/educational reading permission. For copyright or takedown notices, write to ${SUPPORT_EMAIL}.`,
    href: `mailto:${SUPPORT_EMAIL}?subject=Copyright%20%2F%20DMCA%20Inquiry`,
    linkLabel: "Report a copyright concern",
  },
  {
    icon: Mail,
    title: "Support & Account Help",
    badge: "Direct Support",
    body: `Contact ${SUPPORT_EMAIL} for technical issues, bug reports, data export questions, or account recovery assistance.`,
    href: `mailto:${SUPPORT_EMAIL}?subject=Sankalp%20Reader%20Support`,
    linkLabel: `Email ${SUPPORT_EMAIL}`,
  },
];

const READER_GUIDE_ITEMS = [
  {
    icon: Bookmark,
    title: "Silk Ribbon Auto-Resume",
    body: "Pin the bookmark ribbon inside any book to mark your spot on your 3D oak bookcase and jump straight back to your exact slide or page.",
  },
  {
    icon: Layers,
    title: "Slides, Scroll & PDF View",
    body: "Switch effortlessly between paginated Slides, continuous Scroll, and crisp PDF Page View—configured in your workspace preferences.",
  },
  {
    icon: Highlighter,
    title: "Highlighter & Eraser",
    body: "Mark key passages with color-coded inks and switch to the Eraser tool whenever you want to remove a highlight. All highlights sync to your account.",
  },
  {
    icon: Search,
    title: "Search, Contents & Dictionary",
    body: "Jump between chapters via Contents, search across EPUB and TXT documents, or select any word for a quick definition.",
  },
  {
    icon: Volume2,
    title: "Read Aloud (Audio)",
    body: "Listen hands-free with built-in Text-to-Speech, adjustable playback speed, and selectable system voices.",
  },
  {
    icon: Flame,
    title: "Daily Goals & Streaks",
    body: "Track pages read, active reading pace, and consecutive or total reading streaks right from your Reading Desk.",
  },
];

const ACCOUNT_FAQ = [
  {
    question: "What file formats and sizes are supported?",
    answer:
      "Free vaults include 50 MB of private cloud storage (up to 20 MB per file, no fixed book count limit) across PDF, EPUB, and TXT, plus a 7-day Pro trial. Paid plans unlock 5 GB of storage with no per-file size limit, and your books & highlights stay safe even after a trial or plan ends.",
  },
  {
    question: "Does my reading data sync across devices?",
    answer:
      "Yes. When signed in, your uploaded books, highlights, Silk Ribbons, reading statistics, and display preferences sync automatically across browsers and devices.",
  },
  {
    question: "How do I export my data or delete my account?",
    answer:
      "Open Profile from your profile menu to download a JSON export of your account and library metadata, or permanently delete your account and all stored files.",
  },
];

export function HelpContentInline() {
  const [suggestOpen, setSuggestOpen] = useState(false);

  return (
    <main className="w-full space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4 sm:pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Documentation, Support &amp; Policy
          </p>
          <h1 className="mt-1 font-serif text-[24px] sm:text-[32px] lg:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Help &amp; Legal
          </h1>
          <p className="mt-1 text-[13px] sm:text-[14px] text-[var(--muted)]">
            Terms, privacy commitments, Reading Desk guides, and direct support.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSuggestOpen(true)}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
        >
          <Lightbulb className="h-4 w-4" strokeWidth={1.85} />
          <span>Send Suggestion / Bug Report</span>
        </button>
      </div>

      {/* Legal & Support Cards */}
      <div className="grid gap-3.5 sm:gap-5 md:grid-cols-2">
        {LEGAL_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.title}
              className="shadow-classic-card flex flex-col justify-between space-y-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--accent)]">
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                      {item.title}
                    </h2>
                  </div>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {item.badge}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-[var(--muted)]">{item.body}</p>
              </div>
              {item.href && item.linkLabel && (
                <div className="pt-1">
                  {item.href.startsWith("mailto:") ? (
                    <a
                      href={item.href}
                      className="inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      {item.linkLabel} &rarr;
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      className="inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      {item.linkLabel} &rarr;
                    </Link>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Reading Desk Guide */}
      <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[var(--accent)]">
          <HelpCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
            Reading Desk Guide
          </h2>
        </div>
        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {READER_GUIDE_ITEMS.map((guide) => {
            const Icon = guide.icon;
            return (
              <div
                key={guide.title}
                className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4"
              >
                <div className="flex items-center gap-2 text-[var(--accent)]">
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                  <p className="font-semibold text-[var(--text)]">{guide.title}</p>
                </div>
                <p className="mt-1.5 leading-relaxed text-[var(--muted)]">{guide.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Account & Vault FAQ */}
      <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[var(--accent)]">
          <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
            Account &amp; Vault Reference
          </h2>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {ACCOUNT_FAQ.map((faq) => (
            <div key={faq.question} className="py-3 first:pt-0 last:pb-0">
              <p className="text-sm font-semibold text-[var(--text)]">{faq.question}</p>
              <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[var(--muted)]">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      <SuggestionDialog open={suggestOpen} onClose={() => setSuggestOpen(false)} />
    </main>
  );
}
