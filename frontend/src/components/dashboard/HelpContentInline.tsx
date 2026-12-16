"use client";

import Link from "next/link";
import { BookOpen, FileCheck2, HelpCircle, Lock, Mail } from "lucide-react";

const SUPPORT_EMAIL = "sankalpreader03@gmail.com";

const LEGAL_ITEMS = [
  {
    icon: Lock,
    title: "Terms of Service",
    body: "Sankalp Reader provides a private reading vault for your own documents and reading progress. Your uploaded books and bookmarks always remain yours.",
    href: "/terms",
    linkLabel: "Read full Terms",
  },
  {
    icon: FileCheck2,
    title: "Privacy Policy",
    body: "Personal books, Silk Ribbons, and reading activity are never sold, publicly indexed, shared with advertisers, or used to train AI models.",
    href: "/privacy",
    linkLabel: "Read full Privacy Policy",
  },
  {
    icon: BookOpen,
    title: "Copyright & DMCA",
    body: `Users should only upload materials they hold personal rights or educational permission to store. Contact ${SUPPORT_EMAIL} for takedown inquiries.`,
  },
  {
    icon: Mail,
    title: "Support Contact",
    body: `Reach us directly at ${SUPPORT_EMAIL} for technical questions, bug reports, data export help, or account recovery assistance.`,
    href: `mailto:${SUPPORT_EMAIL}`,
    linkLabel: `Email ${SUPPORT_EMAIL}`,
  },
];

export function HelpContentInline() {
  return (
    <main className="w-full space-y-4 sm:space-y-6">
      <div className="border-b border-[var(--border)] pb-4 sm:pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Documentation &amp; Policy
        </p>
        <h1 className="mt-1 font-serif text-[24px] sm:text-[32px] lg:text-[34px] font-semibold leading-tight text-[var(--text)]">
          Help &amp; Legal
        </h1>
        <p className="mt-1 text-[13px] sm:text-[14px] text-[var(--muted)]">
          Privacy commitments, vault terms, support contact, and Reading Desk tips.
        </p>
      </div>

      <div className="grid gap-3.5 sm:gap-5 md:grid-cols-2">
        {LEGAL_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.title}
              className="shadow-classic-card space-y-2.5 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                  {item.title}
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[var(--muted)]">{item.body}</p>
              {item.href && item.linkLabel && (
                <div className="pt-1">
                  {item.href.startsWith("mailto:") ? (
                    <a
                      href={item.href}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      {item.linkLabel} →
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      {item.linkLabel} →
                    </Link>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <section className="shadow-classic-card space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-2 text-[var(--accent)]">
          <HelpCircle className="h-4 w-4" strokeWidth={1.75} />
          <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
            Reading Desk Tips
          </h2>
        </div>
        <div className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
            <p className="font-semibold text-[var(--text)]">Silk Ribbon Auto-Resume</p>
            <p className="mt-1 text-[var(--muted)]">
              Pin the bookmark ribbon inside any book to see it on your 3D oak shelf and jump straight
              back to your exact slide or page.
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
            <p className="font-semibold text-[var(--text)]">Three Reading Layouts</p>
            <p className="mt-1 text-[var(--muted)]">
              Switch anytime between Slides, continuous Scroll, and crisp PDF Page View with Paper,
              Sepia, or Night themes.
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
            <p className="font-semibold text-[var(--text)]">Search, Dictionary &amp; Audio</p>
            <p className="mt-1 text-[var(--muted)]">
              Use the right utility rail to jump chapters via Contents, search across every page,
              look up words, or listen with Read Aloud.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
