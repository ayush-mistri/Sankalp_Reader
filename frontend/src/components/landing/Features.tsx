import Image from "next/image";
import {
  Bookmark,
  BookOpen,
  GraduationCap,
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
              <span>Just Read · Live Now</span>
            </div>
            <h3 className="font-serif text-[20px] sm:text-[24px] font-semibold text-[var(--text)]">
              Distraction-free reading across every format
            </h3>
            <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--muted)]">
              Open PDF, EPUB, and TXT files in a warm, fast reader tuned for phones and laptops.
              Flip cleanly between Slides, continuous Scroll, and crisp PDF Page View without fighting
              cluttered menus.
            </p>
            <ul className="space-y-1.5 sm:space-y-2 text-[13px] sm:text-[14px] text-[var(--text)]">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--eyebrow)]" />
                <span>Silk Ribbon bookmark &amp; automatic page resume across every book</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent-emerald)]" />
                <span>In-book search with match stepper &amp; interactive Table of Contents</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--muted)]" />
                <span>Tap-to-Define English dictionary, Read Aloud TTS &amp; Paper/Sepia/Night themes</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Row 2: Live Privacy + Upcoming Study Desk preview */}
        <div className="scroll-reveal hover-lift card-stagger-1 shadow-classic-card grid items-center gap-4 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-7 lg:p-8 lg:grid-cols-[1.15fr_0.95fr]">
          <div className="min-w-0 space-y-3 sm:space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              <Sparkles className="h-3 w-3" />
              <span>Comfort &amp; Habit · Plus Study Desk Soon</span>
            </div>
            <h3 className="font-serif text-[20px] sm:text-[24px] font-semibold text-[var(--text)]">
              Daily reading rhythm today. Deeper study tools ahead.
            </h3>
            <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--muted)]">
              Build a calm daily reading habit with Paper, Sepia, and Night themes, daily page
              goals, and a 100 MB private vault. When Study Desk launches in Phase 2, you can toggle
              notes and flashcards on top of the exact same books.
            </p>
            <div className="grid gap-2.5 sm:gap-3 pt-1 sm:pt-2 sm:grid-cols-2">
              <div className="hover-lift rounded-[12px] sm:rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <Bookmark className="h-4 w-4 text-[var(--accent-emerald)]" />
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
                    Active
                  </span>
                </div>
                <p className="mt-2 font-serif text-[15px] sm:text-base font-semibold text-[var(--text)]">
                  Goals, Streaks &amp; Vault
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Track daily pages, build streaks, sort formats &amp; keep Trash recovery private.
                </p>
              </div>

              <div className="hover-lift rounded-[12px] sm:rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <GraduationCap className="h-4 w-4 text-[var(--eyebrow)]" />
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                    Coming Soon
                  </span>
                </div>
                <p className="mt-2 font-serif text-[15px] sm:text-base font-semibold text-[var(--text)]">
                  Study Desk Toolkit
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  18-ink highlights, margin notes, writable sticky bands, WPM stats &amp; SM-2 flashcards.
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
