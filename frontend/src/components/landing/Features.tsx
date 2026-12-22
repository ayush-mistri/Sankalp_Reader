import Image from "next/image";
import {
  Bookmark,
  BookOpen,
  FolderKanban,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export function Features() {
  return (
    <section id="features" className="py-6 sm:py-10">
      <div className="mx-auto w-full max-w-[1440px] space-y-5 sm:space-y-8 px-3.5 sm:px-7 lg:px-10">
        <div className="max-w-2xl">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
            Crafted For Readers
          </p>
          <h2 className="mt-1.5 sm:mt-2 font-serif text-[clamp(1.4rem,1.05rem+1.5vw,2.25rem)] font-semibold tracking-tight text-[var(--text)]">
            Every comfort of a physical bookshop shelf, built for digital focus.
          </h2>
        </div>

        {/* Row 1: Classic Oak Bookshelf photo + Reading Desk core capabilities */}
        <div className="scroll-reveal hover-lift shadow-classic-card grid items-center gap-4 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-7 lg:p-8 lg:grid-cols-[0.95fr_1.15fr]">
          <div className="photo-zoom image-reveal shadow-classic-photo relative mx-auto aspect-[16/10] lg:aspect-[4/3] w-full max-w-[340px] sm:max-w-[440px] lg:max-w-none min-w-0 overflow-hidden rounded-[14px] sm:rounded-[16px] border border-[var(--border)]">
            <Image
              src="/images/classic-shelf.jpg"
              alt="Curated dark oak library bookshelf with cloth-bound books"
              fill
              sizes="(max-width: 640px) 340px, (max-width: 1024px) 440px, 44vw"
              className="object-cover"
            />
          </div>

          <div className="min-w-0 space-y-3 sm:space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
              <BookOpen className="h-3 w-3" />
              <span>Reading Workspace</span>
            </div>
            <h3 className="font-serif text-[20px] sm:text-[24px] font-semibold text-[var(--text)]">
              Calm, focused reading in every format
            </h3>
            <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--muted)]">
              Open your PDF, EPUB, and TXT books in Slides, Scroll, or PDF Page View — built for
              effortless reading on phones and laptops.
            </p>
            <ul className="space-y-1.5 sm:space-y-2 text-[13px] sm:text-[14px] text-[var(--text)]">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--eyebrow)]" />
                <span>Silk Ribbon bookmarks to resume right where you left off</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent-emerald)]" />
                <span>Ink highlights, margin notes, sticky bands, and fast in-book search</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--muted)]" />
                <span>Built-in Read Aloud, word meaning lookup, and custom font sizes &amp; themes</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Row 2: Habits, Folders & Personalization */}
        <div className="scroll-reveal hover-lift card-stagger-1 shadow-classic-card grid items-center gap-4 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-7 lg:p-8 lg:grid-cols-[1.15fr_0.95fr]">
          <div className="min-w-0 space-y-3 sm:space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              <Sparkles className="h-3 w-3" />
              <span>Habits, Folders &amp; Focus</span>
            </div>
            <h3 className="font-serif text-[20px] sm:text-[24px] font-semibold text-[var(--text)]">
              Organize your library. Build a lasting reading habit.
            </h3>
            <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--muted)]">
              Track your daily page goals, train your eye-span with Word Flash, and tailor your
              dashboard and sidebar to show only what matters to you.
            </p>
            <div className="grid gap-2.5 sm:gap-3 pt-1 sm:pt-2 sm:grid-cols-2">
              <div className="hover-lift rounded-[12px] sm:rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <Bookmark className="h-4 w-4 text-[var(--accent-emerald)]" />
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
                    Included
                  </span>
                </div>
                <p className="mt-2 font-serif text-[15px] sm:text-base font-semibold text-[var(--text)]">
                  Goals, Streaks &amp; Word Flash
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Set daily page targets, monitor WPM reading rhythm, and sharpen recall with Word
                  Flash drills.
                </p>
              </div>

              <div className="hover-lift rounded-[12px] sm:rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <FolderKanban className="h-4 w-4 text-[var(--eyebrow)]" />
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
                    Included
                  </span>
                </div>
                <p className="mt-2 font-serif text-[15px] sm:text-base font-semibold text-[var(--text)]">
                  Folders &amp; Custom Desk
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Group books into custom folders while keeping your full 3D shelf, and toggle
                  dashboard cards in Settings.
                </p>
              </div>
            </div>

            <p className="flex items-center gap-2 text-xs text-[var(--muted)] pt-1">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
              <span>Private by design: your books stay yours and are never shared or used to train AI.</span>
            </p>
          </div>

          <div className="photo-zoom image-reveal shadow-classic-photo relative order-first lg:order-last mx-auto aspect-[16/10] lg:aspect-[4/3] w-full max-w-[340px] sm:max-w-[440px] lg:max-w-none min-w-0 overflow-hidden rounded-[14px] sm:rounded-[16px] border border-[var(--border)]">
            <Image
              src="/images/notes-cards.jpg"
              alt="Archival cream study cards and fountain pen on dark slate"
              fill
              sizes="(max-width: 640px) 340px, (max-width: 1024px) 440px, 44vw"
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
