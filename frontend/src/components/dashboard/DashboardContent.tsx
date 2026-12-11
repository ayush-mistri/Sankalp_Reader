"use client";

import Link from "next/link";
import { BookOpen, CheckCircle2, Layers } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  subscribeLibrary,
} from "@/lib/localBookStore";
import { useShelfRows } from "@/lib/useShelfRows";

const WEEK_BARS = [
  { day: "Mon", pages: 11, pct: 48, active: false },
  { day: "Tue", pages: 16, pct: 70, active: false },
  { day: "Wed", pages: 13, pct: 56, active: false },
  { day: "Thu", pages: 21, pct: 92, active: true },
  { day: "Fri", pages: 15, pct: 65, active: false },
  { day: "Sat", pages: 10, pct: 44, active: false },
  { day: "Sun", pages: 14, pct: 61, active: false },
];

const RECENT_HIGHLIGHTS = [
  {
    id: "1",
    bookId: "demo-1",
    book: "How to Take Smart Notes",
    text: "Habits are the compound interest of self-improvement.",
    tag: "Idea",
  },
  {
    id: "2",
    bookId: "demo-1",
    book: "How to Take Smart Notes",
    text: "You do not rise to the level of your goals. You fall to the level of your systems.",
    tag: "Quote",
  },
  {
    id: "3",
    bookId: "demo-1",
    book: "How to Take Smart Notes",
    text: "Every highlight should carry a reason—turn reading into a conversation across time.",
    tag: "To-do",
  },
  {
    id: "4",
    bookId: "demo-2",
    book: "Meditations",
    text: "You have power over your mind—not outside events. Realize this, and you will find strength.",
    tag: "Quote",
  },
  {
    id: "5",
    bookId: "demo-3",
    book: "Thinking in Systems",
    text: "A system isn't just any old collection of things; it's an interconnected set of elements.",
    tag: "Doubt",
  },
];

const SPINE_STYLES = [
  { height: 132, front: "#204E3A", side: "#122E22", top: "#2D7A58", text: "#F2EFE9" },
  { height: 116, front: "#4F2D2B", side: "#301A19", top: "#784643", text: "#F2EFE9" },
  { height: 138, front: "#2B3A42", side: "#1A2429", top: "#445A66", text: "#F2EFE9" },
  { height: 122, front: "#B89352", side: "#876934", top: "#D4A359", text: "#101512" },
  { height: 126, front: "#5A3E2B", side: "#382519", top: "#8A6245", text: "#F2EFE9" },
];

const noopSubscribe = () => () => {};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardContent({ onOpenBook }: { onOpenBook?: (bookId: string) => void }) {
  const greeting = useSyncExternalStore(
    noopSubscribe,
    getGreeting,
    () => "Welcome back"
  );
  const { books, trash } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  const featuredBook = books[0];
  const shelfBooks = useMemo(
    () =>
      books.slice(0, 5).map((b, idx) => ({
        ...b,
        ...SPINE_STYLES[idx % SPINE_STYLES.length],
      })),
    [books]
  );
  const { containerRef: recentShelfRef, rows: recentShelfRows } = useShelfRows(shelfBooks, {
    spineWidthMobile: 46,
    spineWidthDesktop: 46,
    gap: 12,
    innerPadding: 8,
    defaultPerRow: 5,
  });
  const usedBytes =
    books.reduce((sum, b) => sum + b.sizeBytes, 0) +
    trash.reduce((sum, b) => sum + b.sizeBytes, 0);
  const usedMb = Math.round((usedBytes / (1024 * 1024)) * 10) / 10;
  const usedPct = Math.min(100, Math.max(1, Math.round((usedMb / 100) * 100)));

  const totalDue = 7;
  const remainingDue = Math.max(0, totalDue - reviewedCount);
  const currentCard = RECENT_HIGHLIGHTS[reviewIndex % RECENT_HIGHLIGHTS.length];
  const reviewFinished = reviewedCount >= totalDue;

  function handleRateCard() {
    setReviewedCount((c) => c + 1);
    setReviewIndex((i) => i + 1);
    setShowAnswer(false);
  }

  function handleOpenRevision() {
    setReviewOpen(true);
    setShowAnswer(false);
  }

  return (
    <main className="w-full space-y-6">
      {/* 1. Greeting + Primary Revision Action */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
            Daily Briefing
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            {greeting}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            {remainingDue > 0
              ? `You have ${remainingDue} cards due and 6 pages left for today's reading goal.`
              : "Today's revision is complete. Pick up where you stopped reading."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenRevision}
          className="shadow-classic-card inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[var(--accent)] px-5 text-[14px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
        >
          <Layers className="h-4 w-4" strokeWidth={1.75} />
          <span>Start today&apos;s revision</span>
        </button>
      </div>

      {/* 2. Continue Reading (with editorial cover frame) + Today's Revision */}
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div className="hover-lift shadow-classic-card grid items-center gap-5 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:grid-cols-[1fr_188px] sm:p-6">
          <div className="flex h-full flex-col justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                Continue reading
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[var(--text)]">
                {featuredBook?.title ?? "How to Take Smart Notes"}
              </h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {featuredBook?.author || "Personal Volume"} · {featuredBook?.format.toUpperCase() ?? "PDF"} · {featuredBook?.progressPercent ?? 0}% complete
              </p>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${featuredBook?.progressPercent ?? 0}%` }}
                />
              </div>
            </div>

            <div className="mt-5">
              <Link
                href={`/reader/${encodeURIComponent(featuredBook?.id ?? "demo-1")}`}
                onClick={(e) => {
                  if (onOpenBook) {
                    e.preventDefault();
                    onOpenBook(featuredBook?.id ?? "demo-1");
                  }
                }}
                className="inline-flex min-h-[42px] w-fit items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
                Continue reading
              </Link>
            </div>
          </div>

          <div className="photo-zoom shadow-classic-photo hidden overflow-hidden rounded-[12px] border border-[var(--border)] sm:block">
            <img
              src={featuredBook?.coverDataUrl || "/images/hero-desk.jpg"}
              alt={featuredBook?.coverDataUrl ? `${featuredBook.title} cover` : "Open book and brass fountain pen on study desk"}
              className="aspect-[4/3] h-auto w-full object-cover object-top"
            />
          </div>
        </div>

        <div
          className="hover-lift shadow-classic-card flex flex-col justify-between rounded-[18px] border border-[#D4A359]/45 p-5 sm:p-6 text-[#FAF7F0]"
          style={{
            background: "linear-gradient(135deg, var(--featured-grad-from), var(--featured-grad-to))",
          }}
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E2B365]">
              Today&apos;s revision
            </p>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="font-serif text-4xl font-bold text-[#FAF7F0] tabular-nums">
                {remainingDue}
              </span>
              <span className="text-sm text-[#D2DDD6]">
                {remainingDue === 1 ? "card due today" : "cards due today"}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#D2DDD6]">
              Quiet SM-2 spaced recall scheduled from your active books and saved notes.
            </p>
          </div>

          <div className="mt-5">
            <button
              type="button"
              onClick={handleOpenRevision}
              className="inline-flex min-h-[42px] w-fit items-center rounded-[10px] bg-[#E2B365] px-5 text-xs font-semibold text-[#0E1612] hover:bg-[#EEC37B]"
            >
              {remainingDue > 0 ? "Start session" : "Review again"}
            </button>
          </div>
        </div>
      </div>

      {/* 3. Daily Goal Ring + Reading Streak + Pages This Week Chart */}
      <div className="grid gap-5 md:grid-cols-3">
        {/* Daily Goal Ring */}
        <div className="hover-lift shadow-classic-card flex items-center gap-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <svg width="78" height="78" viewBox="0 0 52 52" aria-hidden="true" className="shrink-0">
            <circle cx="26" cy="26" r="20" stroke="var(--surface-2)" strokeWidth="5" fill="none" />
            <circle
              cx="26"
              cy="26"
              r="20"
              stroke="var(--accent)"
              strokeWidth="5"
              fill="none"
              strokeDasharray="125.6"
              strokeDashoffset="37.7"
              strokeLinecap="round"
              transform="rotate(-90 26 26)"
            />
            <text
              x="26"
              y="30"
              textAnchor="middle"
              className="fill-[var(--text)] text-[11px] font-semibold"
            >
              70%
            </text>
          </svg>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              Daily goal
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[var(--text)]">
              14 of 20 pages
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">6 pages left today</p>
          </div>
        </div>

        {/* Reading Streak (Classic Ink Well SVG) */}
        <div className="hover-lift shadow-classic-card flex items-center gap-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <svg
            width="56"
            height="64"
            viewBox="0 0 56 64"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="20" y="6" width="16" height="8" rx="2" fill="var(--accent)" />
            <path
              d="M16 18 C12 20 10 25 10 31 V52 C10 55.3 12.7 58 16 58 H40 C43.3 58 46 55.3 46 52 V31 C46 25 44 20 40 18 H16 Z"
              fill="var(--surface-2)"
              stroke="var(--border)"
              strokeWidth="2"
            />
            <path
              d="M12 34 H44 V52 C44 54.2 42.2 56 40 56 H16 C13.8 56 12 54.2 12 52 V34 Z"
              fill="var(--accent-emerald)"
            />
            <path d="M12 34 Q28 31 44 34" stroke="var(--accent)" strokeWidth="2" fill="none" />
          </svg>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              Reading streak
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[var(--text)]">
              5 days
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">Best streak: 12 days</p>
          </div>
        </div>

        {/* Pages This Week Bar Chart */}
        <div className="hover-lift shadow-classic-card flex flex-col justify-between rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              Pages this week
            </p>
            <span className="font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
              100 pages
            </span>
          </div>
          <div className="mt-3 flex h-24 items-end justify-between gap-2">
            {WEEK_BARS.map((b, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <div className="flex h-16 w-full items-end">
                  <div
                    title={`${b.day}: ${b.pages} pages`}
                    className={`w-full rounded-t-[6px] ${
                      b.active
                        ? "bg-[var(--accent)]"
                        : "border border-[var(--border)] bg-[var(--surface-2)]"
                    }`}
                    style={{ height: `${b.pct}%` }}
                  />
                </div>
                <span className="text-[11px] text-[var(--muted)]">{b.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Recent Highlights (last 5) + Small Shelf of Recent Books & Storage */}
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        {/* Recent Highlights */}
        <div className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              Recent highlights
            </p>
            <Link
              href="/reader/demo-1"
              onClick={(e) => {
                if (onOpenBook) {
                  e.preventDefault();
                  onOpenBook("demo-1");
                }
              }}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Open reader
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {RECENT_HIGHLIGHTS.map((hl) => {
              const borderColor =
                hl.tag === "Quote"
                  ? "#4F8EC9"
                  : hl.tag === "To-do"
                  ? "#2D8E62"
                  : hl.tag === "Doubt"
                  ? "#C95D5D"
                  : "#D4A359";
              return (
                <Link
                  key={hl.id}
                  href={`/reader/${hl.bookId}`}
                  onClick={(e) => {
                    if (onOpenBook) {
                      e.preventDefault();
                      onOpenBook(hl.bookId);
                    }
                  }}
                  style={{ borderLeftColor: borderColor }}
                  className="hover-lift block rounded-[12px] border border-[var(--border)] border-l-4 bg-[var(--surface-2)] px-4 py-3 hover:border-[var(--accent)]"
                >
                  <p className="font-serif text-[15px] leading-snug text-[var(--text)]">
                    &ldquo;{hl.text}&rdquo;
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--muted)]">
                    {hl.book} ·{" "}
                    <span className="font-semibold" style={{ color: borderColor }}>
                      {hl.tag}
                    </span>
                  </p>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Small Shelf of Recent Books + Storage Meter */}
        <div className="shadow-classic-card flex flex-col justify-between rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              Recent books
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Select any volume to resume inside the study reader.
            </p>

            <div
              ref={recentShelfRef}
              className="mt-5 space-y-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)]/65 px-3 pt-6 pb-3"
            >
              {recentShelfRows.map((rowBooks, rowIdx) => (
                <div key={`recent-shelf-${rowIdx}`} className="pt-2">
                  <div className="flex items-end justify-center gap-3 px-1">
                    {rowBooks.map((book) => (
                      <Link
                        key={book.id}
                        href={`/reader/${encodeURIComponent(book.id)}`}
                        onClick={(e) => {
                          if (onOpenBook) {
                            e.preventDefault();
                            onOpenBook(book.id);
                          }
                        }}
                        title={`${book.title} (${book.progressPercent ?? 0}%)`}
                        className="book-spine relative shrink-0 shadow-[4px_8px_18px_rgba(0,0,0,0.4)] hover:outline-2 hover:outline-offset-2 hover:outline-[var(--accent)] rounded-[4px]"
                        style={{ height: `${book.height}px`, width: "46px" }}
                      >
                        <div
                          className="h-2.5 w-full"
                          style={{
                            backgroundColor: book.top,
                            transform: "skewX(-35deg) translateX(2px)",
                          }}
                        />
                        <div className="flex h-[calc(100%-10px)] w-full">
                          <div
                            className="flex flex-1 items-center justify-center rounded-bl-[4px] px-1 overflow-hidden"
                            style={{ backgroundColor: book.front, color: book.text }}
                          >
                            <span
                              className="max-h-[100px] overflow-hidden text-ellipsis whitespace-nowrap font-serif text-[12px] font-semibold tracking-wide"
                              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                            >
                              {book.title}
                            </span>
                          </div>
                          <div className="w-1.5 rounded-br-[4px]" style={{ backgroundColor: book.side }} />
                        </div>
                      </Link>
                    ))}
                  </div>
                  <div className="h-3.5 w-full rounded-full border-t border-[var(--shelf-ledge-border)] bg-[var(--shelf-ledge)] shadow-[0_6px_14px_rgba(0,0,0,0.35)]" />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text)]">Private Vault Storage</span>
              <span className="font-mono tabular-nums text-[var(--muted)]">{usedMb} MB of 100 MB</span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--panel-bg)]">
              <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${usedPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* SM-2 Today's Revision Modal */}
      {reviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
        >
          <div className="dialog-enter shadow-classic-hero w-full max-w-md rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6">
            {reviewFinished ? (
              <div className="space-y-3 py-4 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--accent)]" strokeWidth={1.75} />
                <h3 className="font-serif text-2xl font-semibold text-[var(--text)]">
                  All caught up for today
                </h3>
                <p className="text-sm text-[var(--muted)]">
                  You reviewed all {totalDue} cards due today.
                </p>
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="mt-2 inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent)] px-6 text-xs font-semibold text-[var(--accent-fg)]"
                >
                  Back to Overview
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>
                    {currentCard.book} · Card {reviewedCount + 1} of {totalDue}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReviewOpen(false)}
                    className="font-semibold text-[var(--text)] hover:text-[var(--accent)]"
                  >
                    Close
                  </button>
                </div>

                <div className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                    {currentCard.tag}
                  </p>
                  <p className="mt-2 font-serif text-lg leading-relaxed text-[var(--text)]">
                    &ldquo;{currentCard.text}&rdquo;
                  </p>
                  {showAnswer && (
                    <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
                      Recall prompt: How does this apply to what you&apos;re working on today?
                    </p>
                  )}
                </div>

                {!showAnswer ? (
                  <button
                    type="button"
                    onClick={() => setShowAnswer(true)}
                    className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                  >
                    Show note &amp; rate
                  </button>
                ) : (
                  <div className="mt-5 grid grid-cols-4 gap-2">
                    {["Again", "Hard", "Good", "Easy"].map((rating) => (
                      <button
                        key={rating}
                        type="button"
                        onClick={handleRateCard}
                        className="min-h-[44px] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                      >
                        {rating}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
