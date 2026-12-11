import { BookOpen, ShieldCheck } from "lucide-react";

export function Features() {
  return (
    <section id="features" className="py-10">
      <div className="mx-auto w-[82%] max-w-[1600px] space-y-8 max-[860px]:w-full max-[860px]:px-5">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
            Built For Retention
          </p>
          <h2 className="mt-2 font-serif text-[28px] sm:text-[36px] font-semibold tracking-tight text-[var(--text)]">
            Other readers help you finish a book. Sankalp keeps what was in it.
          </h2>
        </div>

        {/* Row 1: Photo left, copy right */}
        <div className="scroll-reveal shadow-classic-card grid items-center gap-8 rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 lg:grid-cols-[0.95fr_1.15fr]">
          <div className="photo-zoom shadow-classic-photo overflow-hidden rounded-[16px] border border-[var(--border)]">
            <img
              src="/images/notes-cards.jpg"
              alt="Archival cream flashcards and fountain pen on dark slate"
              className="h-auto w-full object-cover aspect-[4/3]"
            />
          </div>

          <div className="space-y-4">
            <h3 className="font-serif text-[24px] font-semibold text-[var(--text)]">
              Notes that come back to you
            </h3>
            <p className="text-[15px] leading-relaxed text-[var(--muted)]">
              Turn any highlight into a flashcard in one tap. Our calm SM-2 spaced schedule brings
              back the right ideas right before you forget them—in the app or by daily email.
            </p>
            <ul className="space-y-2 text-[14px] text-[var(--text)]">
              <li className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-[var(--eyebrow)]" />
                Four ink colours with meaning: Idea, Quote, Doubt, To-do
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-[var(--accent-emerald)]" />
                One searchable library and backlinks across every book
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-[var(--muted)]" />
                Import Kindle My Clippings.txt &amp; Readwise CSV; export to Obsidian, Notion, Anki
              </li>
            </ul>
          </div>
        </div>

        {/* Row 2: Copy left, bookshelf photo right */}
        <div className="scroll-reveal shadow-classic-card grid items-center gap-8 rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 lg:grid-cols-[1.15fr_0.95fr]">
          <div className="space-y-4">
            <h3 className="font-serif text-[24px] font-semibold text-[var(--text)]">
              Your own shelf, comfortable on any screen
            </h3>
            <p className="text-[15px] leading-relaxed text-[var(--muted)]">
              PDF, EPUB, and TXT inside one distraction-free study desk. Adjust fonts, spacing,
              dyslexia mode, text-to-speech, and tap-a-word meanings—engineered to load quickly
              even on modest phones.
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <div className="hover-lift rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
                <BookOpen className="h-4 w-4 text-[var(--eyebrow)]" />
                <p className="mt-2 font-serif text-base font-semibold text-[var(--text)]">
                  Resume Anywhere
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Bookmarks, progress, and margin notes stay synced across laptop and mobile.
                </p>
              </div>
              <div className="hover-lift rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-emerald)]" />
                <p className="mt-2 font-serif text-base font-semibold text-[var(--text)]">
                  Private by Design
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Files remain private to you and are never shared or used to train AI.
                </p>
              </div>
            </div>
          </div>

          <div className="photo-zoom shadow-classic-photo overflow-hidden rounded-[16px] border border-[var(--border)]">
            <img
              src="/images/classic-shelf.jpg"
              alt="Curated dark oak library bookshelf with cloth-bound books"
              className="h-auto w-full object-cover aspect-[4/3]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
