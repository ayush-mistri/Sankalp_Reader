"use client";

import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  Layers,
  Sparkles,
  Tag,
  Target,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  type LibraryStudyItem,
  collectLibraryStudyFeed,
  computeReadingMetrics,
  formatRelativeReadDate,
  getLibrarySnapshot,
  getReadingStatsSnapshot,
  getServerLibrarySnapshot,
  getServerReadingStatsSnapshot,
  recordReadingActivity,
  subscribeLibrary,
  subscribeReadingStats,
  toggleBookFavourite,
  updateReadingGoals,
} from "@/lib/localBookStore";
import { WoodBookcaseShelf } from "@/components/library/BookshelfSpines";
import { useWorkspacePrefs } from "@/lib/workspaceModeStore";

const CURATED_STARTER_ITEMS: LibraryStudyItem[] = [
  {
    id: "starter-1",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    kind: "highlight" as const,
    text: "Habits are the compound interest of self-improvement.",
    tag: "Idea",
    accentColor: "#D4A359",
  },
  {
    id: "starter-2",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    kind: "highlight" as const,
    text: "You do not rise to the level of your goals. You fall to the level of your systems.",
    tag: "Quote",
    accentColor: "#4F8EC9",
  },
  {
    id: "starter-3",
    bookId: "demo-2",
    bookTitle: "Meditations",
    kind: "highlight" as const,
    text: "You have power over your mind—not outside events. Realize this, and you will find strength.",
    tag: "Quote",
    accentColor: "#4F8EC9",
  },
  {
    id: "starter-4",
    bookId: "demo-3",
    bookTitle: "Thinking in Systems",
    kind: "highlight" as const,
    text: "A system isn't just any old collection of things; it's an interconnected set of elements.",
    tag: "Doubt",
    accentColor: "#C95D5D",
  },
  {
    id: "starter-5",
    bookId: "demo-1",
    bookTitle: "How to Take Smart Notes",
    kind: "highlight" as const,
    text: "Every highlight should carry a reason—turn reading into a conversation across time.",
    tag: "To-do",
    accentColor: "#2D8E62",
  },
];

const GOAL_PRESETS = [10, 20, 35, 50] as const;

const noopSubscribe = () => () => {};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatFocusDuration(totalSeconds: number): string {
  if (totalSeconds < 60) {
    return totalSeconds > 0 ? `${totalSeconds}s` : "0m";
  }
  const mins = Math.round(totalSeconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function formatCompactCount(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(n);
}

function getPaceTier(wpm: number): { label: string; hint: string } {
  if (wpm <= 0) return { label: "Ready to measure", hint: "Read for ~15s inside any book to calculate your pace" };
  if (wpm < 170) return { label: "Deep Analytical", hint: "Careful reflection & note capture" };
  if (wpm <= 260) return { label: "Focused Flow", hint: "Balanced recall & steady speed" };
  if (wpm <= 360) return { label: "Brisk Mastery", hint: "Strong momentum with structure" };
  return { label: "Rapid Skim", hint: "High-speed review & scanning" };
}

export function DashboardContent({ onOpenBook }: { onOpenBook?: (bookId: string) => void }) {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  const greeting = useSyncExternalStore(
    noopSubscribe,
    getGreeting,
    () => "Welcome back"
  );
  const { books } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const stats = useSyncExternalStore(
    subscribeReadingStats,
    getReadingStatsSnapshot,
    getServerReadingStatsSnapshot
  );

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [reviewedInModal, setReviewedInModal] = useState(0);
  const [practiceAgain, setPracticeAgain] = useState(false);
  const [chartMode, setChartMode] = useState<"pages" | "minutes" | "wpm">("pages");

  const metrics = useMemo(() => computeReadingMetrics(stats), [stats]);
  const { prefs: workspacePrefs } = useWorkspacePrefs();
  const isReaderMode = workspacePrefs.mode === "reader";
  const showFlashcards = workspacePrefs.features.flashcardsRevision;
  const showSpeedStats = workspacePrefs.features.speedStats;
  const showHighlightsFeed = workspacePrefs.features.highlightsNotes;
  const showBandsFeed = workspacePrefs.features.stickyBands;
  const showStudyFeed = showHighlightsFeed || showBandsFeed;
  const hasLeftAnalyticsCol = showSpeedStats || showStudyFeed;

  const sortedBooks = useMemo(
    () =>
      [...books].sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0)),
    [books]
  );

  const featuredBook = sortedBooks[0];

  const recentBookcaseBooks = useMemo(
    () => sortedBooks.slice(0, hasLeftAnalyticsCol ? 6 : 12),
    [sortedBooks, hasLeftAnalyticsCol]
  );

  const studyFeed = useMemo(() => {
    if (!hydrated) return CURATED_STARTER_ITEMS;
    const live = collectLibraryStudyFeed(books);
    return live.length > 0 ? live : CURATED_STARTER_ITEMS;
  }, [hydrated, books]);

  const filteredStudyFeed = useMemo(() => {
    if (showHighlightsFeed && showBandsFeed) return studyFeed;
    return studyFeed.filter((item) =>
      item.kind === "band" ? showBandsFeed : showHighlightsFeed
    );
  }, [studyFeed, showHighlightsFeed, showBandsFeed]);

  const revisionDeck = useMemo(() => {
    const flashcards = studyFeed.filter((item) => item.isFlashcard || item.kind === "highlight");
    return (flashcards.length > 0 ? flashcards : CURATED_STARTER_ITEMS).slice(0, 8);
  }, [studyFeed]);

  const totalHighlightsAll = books.reduce((sum, b) => sum + (b.highlightsCount ?? 0), 0);
  const totalBandsAll = books.reduce((sum, b) => sum + (b.stickyBandsCount ?? 0), 0);

  const dailyGoalPages = Math.max(1, stats.dailyGoalPages);
  const goalRatio = Math.min(1, metrics.today.pagesRead / dailyGoalPages);
  const goalPct = Math.min(100, Math.round((metrics.today.pagesRead / dailyGoalPages) * 100));
  const pagesRemaining = Math.max(0, dailyGoalPages - metrics.today.pagesRead);
  const estMinutesLeft = Math.max(
    1,
    Math.round((pagesRemaining * 260) / Math.max(100, metrics.activeWpm || stats.targetWpm))
  );

  // Circular goal ring geometry (r = 20 => circumference = 125.66)
  const ringCircumference = 125.66;
  const ringOffset = Number((ringCircumference * (1 - goalRatio)).toFixed(1));

  // Semi-circular WPM speedometer arc geometry (r = 44 => semi-arc length = 138.23)
  const gaugeArcLength = 138.23;
  const speedFraction = metrics.activeWpm > 0 ? Math.min(1, Math.max(0.08, metrics.activeWpm / 450)) : 0.06;
  const gaugeDashOffset = Number((gaugeArcLength * (1 - speedFraction)).toFixed(1));
  const paceTier = getPaceTier(metrics.activeWpm);

  const totalDue = revisionDeck.length;
  const completedCardsToday = Math.min(totalDue, metrics.today.cardsReviewed);
  const remainingDue = Math.max(0, totalDue - completedCardsToday);
  const currentCard = revisionDeck[reviewIndex % Math.max(1, revisionDeck.length)];
  const reviewFinished = practiceAgain ? reviewedInModal >= totalDue : remainingDue === 0;

  // Weekly chart scale
  const chartValues = metrics.weekDays.map((d) =>
    chartMode === "pages" ? d.pagesRead : chartMode === "minutes" ? d.minutesRead : d.wpm
  );
  const chartGoalLine =
    chartMode === "pages"
      ? dailyGoalPages
      : chartMode === "minutes"
      ? stats.dailyMinutesGoal
      : stats.targetWpm;
  const chartMax = Math.max(chartGoalLine, ...chartValues, 10);

  function handleRateCard() {
    recordReadingActivity({ cardsDelta: 1 });
    setReviewedInModal((c) => c + 1);
    setReviewIndex((i) => i + 1);
    setShowAnswer(false);
  }

  function handleOpenRevision() {
    setPracticeAgain(remainingDue === 0);
    setReviewOpen(true);
    setReviewedInModal(0);
    setShowAnswer(false);
  }

  return (
    <main className="w-full space-y-4 sm:space-y-6">
      {/* 1. Dynamic Greeting + Personalized Coaching Brief */}
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 border-b border-[var(--border)] pb-4 sm:pb-5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
            {isReaderMode ? "Daily Reading Space" : "Daily Study Pulse"}
            {hydrated && metrics.todayFormatted ? ` · ${metrics.todayFormatted}` : ""}
          </p>
          <h1 className="mt-1 font-serif text-[24px] sm:text-[32px] lg:text-[34px] font-semibold leading-tight text-[var(--text)]">
            {greeting}
          </h1>
          <p className="mt-1 text-[13px] sm:text-[14px] text-[var(--muted)]">
            {pagesRemaining === 0 ? (
              <>
                Daily goal crushed ({metrics.today.pagesRead} pages read
                {showSpeedStats ? ` · ${formatFocusDuration(metrics.today.activeSeconds)} focus` : ""}). Keep your{" "}
                <span className="font-semibold text-[var(--text)]">
                  {metrics.currentStreakDays}-day streak
                </span>{" "}
                rolling!
              </>
            ) : metrics.currentStreakDays > 0 && !metrics.todayGoalDone ? (
              <>
                Read 1 page to lock Day {metrics.currentStreakDays + 1} of your streak ·{" "}
                {pagesRemaining} pages left
                {showSpeedStats
                  ? ` (~${estMinutesLeft} min at ${metrics.activeWpm > 0 ? metrics.activeWpm : stats.targetWpm} WPM).`
                  : " today."}
              </>
            ) : showSpeedStats && metrics.activeWpm > 0 ? (
              <>
                {pagesRemaining} more {pagesRemaining === 1 ? "page" : "pages"} to reach today&apos;s
                goal — ~{estMinutesLeft} min at your{" "}
                <span className="font-semibold text-[var(--text)]">{metrics.activeWpm} WPM</span>{" "}
                pace.
              </>
            ) : (
              <>
                Set a calm daily target ({pagesRemaining} pages today) — pick up right where you left off.
              </>
            )}
          </p>
        </div>

        {showFlashcards ? (
          <button
            type="button"
            onClick={handleOpenRevision}
            className="shadow-classic-card inline-flex min-h-[42px] sm:min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-[12px] bg-[var(--accent)] px-5 text-[13px] sm:text-[14px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Layers className="h-4 w-4" strokeWidth={1.75} />
            <span>
              {remainingDue > 0 ? `Start revision (${remainingDue})` : "Review flashcards"}
            </span>
          </button>
        ) : (
          featuredBook && (
            <Link
              href={`/reader/${encodeURIComponent(featuredBook.id)}`}
              onClick={(e) => {
                if (onOpenBook) {
                  e.preventDefault();
                  onOpenBook(featuredBook.id);
                }
              }}
              className="shadow-classic-card inline-flex min-h-[42px] sm:min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-[12px] bg-[var(--accent)] px-5 text-[13px] sm:text-[14px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <BookOpen className="h-4 w-4" strokeWidth={1.75} />
              <span>Continue reading</span>
            </Link>
          )
        )}
      </div>

      {/* 2. Continue Reading + Today's Revision Hero Pair */}
      <div className={showFlashcards ? "grid gap-4 sm:gap-5 xl:grid-cols-[1.35fr_1fr]" : "grid gap-4 sm:gap-5"}>
        <div className="panel-enter hover-lift shadow-classic-card grid grid-cols-[1fr_82px] items-center gap-3.5 sm:gap-5 rounded-[16px] sm:rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-[1fr_170px] md:grid-cols-1 lg:grid-cols-[1fr_176px] xl:grid-cols-[1fr_188px] sm:p-6">
          <div className="flex h-full min-w-0 flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                  Continue reading
                </p>
                {featuredBook?.hasRibbon && featuredBook?.ribbonMode === "pinned" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#B83A3A]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B83A3A] dark:text-[#FCA5A5]">
                    Ribbon · {featuredBook.ribbonLabel ?? "Marked"}
                  </span>
                )}
              </div>

              <h2 className="mt-1 sm:mt-1.5 font-serif text-lg sm:text-2xl font-semibold text-[var(--text)] line-clamp-2">
                {featuredBook?.title ?? "How to Take Smart Notes"}
              </h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {featuredBook?.author || "Personal Volume"} ·{" "}
                {featuredBook?.format.toUpperCase() ?? "PDF"} ·{" "}
                {featuredBook?.progressPercent ?? 0}% complete
                {hydrated && featuredBook
                  ? ` · ${formatRelativeReadDate(featuredBook.lastOpenedAt, featuredBook.lastRead)}`
                  : ""}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--surface-2)] px-2 py-0.5">
                  <Sparkles className="h-3 w-3 text-[var(--eyebrow)]" />
                  {featuredBook?.highlightsCount ?? 0} notes
                </span>
                {(featuredBook?.stickyBandsCount ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--surface-2)] px-2 py-0.5">
                    <Tag className="h-3 w-3 text-[var(--accent)]" />
                    {featuredBook?.stickyBandsCount} sticky{" "}
                    {featuredBook?.stickyBandsCount === 1 ? "band" : "bands"}
                  </span>
                )}
              </div>

              <div className="mt-3 sm:mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                  style={{ width: `${featuredBook?.progressPercent ?? 0}%` }}
                />
              </div>
            </div>

            <div className="mt-4 sm:mt-5">
              <Link
                href={`/reader/${encodeURIComponent(featuredBook?.id ?? "demo-1")}`}
                onClick={(e) => {
                  if (onOpenBook) {
                    e.preventDefault();
                    onOpenBook(featuredBook?.id ?? "demo-1");
                  }
                }}
                className="inline-flex min-h-[38px] sm:min-h-[42px] w-fit items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 sm:px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
                <span>{(featuredBook?.progressPercent ?? 0) > 0 ? "Resume reading" : "Open book"}</span>
              </Link>
            </div>
          </div>

          <div className="photo-zoom shadow-classic-photo overflow-hidden rounded-[10px] sm:rounded-[12px] border border-[var(--border)]">
            <img
              src={featuredBook?.coverDataUrl || "/images/hero-desk.jpg"}
              alt={
                featuredBook?.coverDataUrl
                  ? `${featuredBook.title} cover`
                  : "Open book and brass fountain pen on study desk"
              }
              className="aspect-[3/4] sm:aspect-[4/3] h-auto max-h-[112px] sm:max-h-[160px] lg:max-h-none w-full object-cover object-top"
            />
          </div>
        </div>

        {showFlashcards && (
          <div
            className="panel-enter card-stagger-1 hover-lift shadow-classic-card flex flex-col justify-between rounded-[16px] sm:rounded-[18px] border border-[#D4A359]/45 p-4 sm:p-6 text-[#FAF7F0]"
            style={{
              background: "linear-gradient(135deg, var(--featured-grad-from), var(--featured-grad-to))",
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E2B365]">
                  Active recall &amp; revision
                </p>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#E2B365]">
                  {completedCardsToday}/{totalDue} done
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <span className="font-serif text-4xl font-bold text-[#FAF7F0] tabular-nums">
                  {remainingDue}
                </span>
                <span className="text-sm text-[#D2DDD6]">
                  {remainingDue === 1 ? "card left today" : "cards left today"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#D2DDD6]">
                Spaced review synced from your saved book highlights and sticky flags.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleOpenRevision}
                className="inline-flex min-h-[42px] w-fit items-center rounded-[10px] bg-[#E2B365] px-5 text-xs font-semibold text-[#0E1612] hover:bg-[#EEC37B]"
              >
                {remainingDue > 0 ? "Start session" : "Practice again"}
              </button>
              <span className="font-mono text-[11px] text-[#D2DDD6]">
                {totalHighlightsAll + totalBandsAll} total cues
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 3. Self-Improvement Metrics: Reading Speed Gauge + Daily Goal + Streak Chain + Deep Focus */}
      <div className={`grid gap-3.5 sm:gap-4 ${showSpeedStats ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2"}`}>
        {showSpeedStats && (
          <div className="panel-enter card-stagger-1 hover-lift shadow-classic-card flex flex-col justify-between rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              <Gauge className="h-3.5 w-3.5" />
              Reading speed
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                metrics.wpmDeltaPct >= 0
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--surface-2)] text-[var(--muted)]"
              }`}
            >
              <TrendingUp className="h-2.5 w-2.5" />
              {metrics.wpmDeltaPct > 0
                ? `+${metrics.wpmDeltaPct}% today`
                : metrics.wpmDeltaPct < 0
                ? `${metrics.wpmDeltaPct}% steady`
                : metrics.pagesPerHour > 0
                ? `${metrics.pagesPerHour} p/hr`
                : `Target ${stats.targetWpm}`}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3.5">
            <svg viewBox="0 0 112 68" className="h-14 w-24 shrink-0" aria-hidden="true">
              <path
                d="M 12 58 A 44 44 0 0 1 100 58"
                fill="none"
                stroke="var(--surface-2)"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M 12 58 A 44 44 0 0 1 100 58"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={gaugeArcLength}
                strokeDashoffset={gaugeDashOffset}
                className="transition-all duration-500"
              />
              <text
                x="56"
                y="50"
                textAnchor="middle"
                className="fill-[var(--text)] font-serif text-[17px] font-bold"
              >
                {metrics.activeWpm > 0 ? metrics.activeWpm : "—"}
              </text>
              <text
                x="56"
                y="63"
                textAnchor="middle"
                className="fill-[var(--muted)] font-mono text-[8px] uppercase tracking-wider"
              >
                WPM
              </text>
            </svg>

            <div className="min-w-0">
              <p className="font-serif text-base font-semibold text-[var(--text)] leading-snug">
                {paceTier.label}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                {paceTier.hint}
              </p>
            </div>
          </div>
        </div>
        )}

        {/* Card B: Customizable Daily Goal Ring */}
        <div className="panel-enter card-stagger-2 hover-lift shadow-classic-card flex flex-col justify-between rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              <Target className="h-3.5 w-3.5" />
              Daily goal
            </span>
            <span className="font-mono text-[10px] font-semibold text-[var(--muted)] tabular-nums">
              {pagesRemaining === 0 ? "Goal met" : `${pagesRemaining} left`}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-3.5">
            <svg width="58" height="58" viewBox="0 0 52 52" aria-hidden="true" className="h-14 w-14 shrink-0">
              <circle cx="26" cy="26" r="20" stroke="var(--surface-2)" strokeWidth="5" fill="none" />
              <circle
                cx="26"
                cy="26"
                r="20"
                stroke="var(--accent)"
                strokeWidth="5"
                fill="none"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
                transform="rotate(-90 26 26)"
                className="transition-all duration-500"
              />
              <text
                x="26"
                y="30"
                textAnchor="middle"
                className="fill-[var(--text)] font-mono text-[10px] font-semibold"
              >
                {goalPct}%
              </text>
            </svg>

            <div className="min-w-0 flex-1">
              <p className="font-serif text-lg sm:text-xl font-semibold text-[var(--text)] tabular-nums">
                {metrics.today.pagesRead} / {dailyGoalPages} pages
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateReadingGoals({ dailyGoalPages: preset })}
                    aria-label={`Set daily goal to ${preset} pages`}
                    className={`rounded-[6px] px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                      dailyGoalPages === preset
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {preset}p
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Card C: Reading Streak + 7-Day Habit Dots */}
        <div className="panel-enter card-stagger-3 hover-lift shadow-classic-card flex flex-col justify-between rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              <Flame className="h-3.5 w-3.5 text-[#D97706]" />
              Reading streak
            </span>
            <span className="font-mono text-[10px] text-[var(--muted)] tabular-nums">
              Best {metrics.bestStreakDays}d
            </span>
          </div>

          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="font-serif text-2xl sm:text-[26px] font-bold text-[var(--text)] tabular-nums">
              {metrics.currentStreakDays}
            </span>
            <span className="text-xs font-medium text-[var(--muted)]">
              {metrics.currentStreakDays === 1 ? "consecutive day" : "consecutive days"}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-7 gap-1" aria-label="7-day habit tracker">
            {metrics.weekDays.map((d) => {
              const active = d.pagesRead > 0 || d.minutesRead >= 1;
              return (
                <div key={d.date} className="flex flex-col items-center gap-1">
                  <span
                    title={`${d.label}: ${d.pagesRead} pages`}
                    className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[9px] font-semibold transition-colors ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : d.isToday
                        ? "border-2 border-dashed border-[var(--accent)] text-[var(--accent)]"
                        : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]"
                    }`}
                  >
                    {d.label.slice(0, 1)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Card D: Focus Time & Active Study Capture */}
        {showSpeedStats && (
          <div className="panel-enter card-stagger-3 hover-lift shadow-classic-card flex flex-col justify-between rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                <Clock className="h-3.5 w-3.5" />
                Deep focus
              </span>
              <span className="font-mono text-[10px] text-[var(--muted)] tabular-nums">
                Week: {metrics.weekMinutes}m
              </span>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <div>
                <p className="font-serif text-2xl font-bold text-[var(--text)] tabular-nums">
                  {formatFocusDuration(metrics.today.activeSeconds)}
                </p>
                <p className="text-[11px] text-[var(--muted)]">Focus logged today</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                  {formatCompactCount(metrics.totalWords)}
                </p>
                <p className="text-[10px] text-[var(--muted)]">Words read</p>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2 text-[11px] text-[var(--muted)]">
              <span>{totalHighlightsAll} highlights</span>
              <span>{totalBandsAll} sticky bands</span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Interactive 7-Day Activity Analytics + Recent Books & Vault Storage */}
      <div className={hasLeftAnalyticsCol ? "grid gap-5 lg:grid-cols-[1.25fr_1fr]" : "grid gap-5"}>
        {/* Left column stack: Weekly Activity Chart + Recent Notes & Bands */}
        {hasLeftAnalyticsCol && (
        <div className="space-y-5 min-w-0">
          {showSpeedStats && (
          <div className="panel-enter shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                  Weekly rhythm
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {chartMode === "pages"
                    ? `${metrics.weekPages} pages across the last 7 days`
                    : chartMode === "minutes"
                    ? `${metrics.weekMinutes} focus minutes across the last 7 days`
                    : `Target reading pace: ${stats.targetWpm} WPM`}
                </p>
              </div>

              <div className="inline-flex rounded-[9px] border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { id: "pages", label: "Pages" },
                    { id: "minutes", label: "Time" },
                    { id: "wpm", label: "Speed" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChartMode(tab.id)}
                    className={`rounded-[7px] px-2.5 py-1 transition-colors ${
                      chartMode === tab.id
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative mt-5">
              {/* Target Goal Reference Line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--eyebrow)]/45"
                style={{
                  bottom: `${32 + Math.min(96, Math.round((chartGoalLine / chartMax) * 96))}px`,
                }}
              />

              <div className="flex h-40 items-end justify-between gap-1.5 sm:gap-3">
                {metrics.weekDays.map((d, idx) => {
                  const val = chartValues[idx];
                  const barPct = val > 0 ? Math.max(8, Math.min(100, Math.round((val / chartMax) * 100))) : 4;
                  const metGoal = val >= chartGoalLine && val > 0;
                  return (
                    <div key={d.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="font-mono text-[10px] font-medium text-[var(--muted)] tabular-nums">
                        {val > 0 ? val : "·"}
                      </span>
                      <div className="flex h-24 w-full items-end">
                        <div
                          title={`${d.label}${d.shortDate ? `, ${d.shortDate}` : ""}: ${d.pagesRead} pages · ${d.minutesRead}m · ${d.wpm || metrics.overallWpm} WPM`}
                          className={`w-full rounded-t-[7px] transition-all duration-300 ${
                            d.isToday
                              ? "bg-[var(--accent)] shadow-sm"
                              : metGoal
                              ? "bg-[var(--accent-emerald)]/75"
                              : val > 0
                              ? "border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]"
                              : "border border-dashed border-[var(--border)]/60 bg-transparent"
                          }`}
                          style={{ height: `${barPct}%` }}
                        />
                      </div>
                      <div className="flex flex-col items-center leading-tight">
                        <span
                          className={`text-[11px] font-medium ${
                            d.isToday ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"
                          }`}
                        >
                          {d.isToday ? "Today" : d.label}
                        </span>
                        {d.shortDate && (
                          <span className="whitespace-nowrap font-mono text-[9px] text-[var(--muted)]/80">
                            {d.shortDate}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          )}

          {/* Recent Highlights & Sticky Bands */}
          {showStudyFeed && (
          <div className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                {showHighlightsFeed && showBandsFeed
                  ? "Recent insights & sticky bands"
                  : showBandsFeed
                  ? "Pinned sticky bands"
                  : "Recent insights"}
              </p>
              <Link
                href={`/reader/${encodeURIComponent(featuredBook?.id ?? "demo-1")}`}
                onClick={(e) => {
                  if (onOpenBook) {
                    e.preventDefault();
                    onOpenBook(featuredBook?.id ?? "demo-1");
                  }
                }}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Open reader
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {filteredStudyFeed.length === 0 ? (
                <p className="rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs text-[var(--muted)]">
                  No matching notes or bands yet — open a book to create one anytime.
                </p>
              ) : (
                filteredStudyFeed.slice(0, 5).map((item) => (
                  <Link
                    key={item.id}
                    href={`/reader/${encodeURIComponent(item.bookId)}`}
                    onClick={(e) => {
                      if (onOpenBook) {
                        e.preventDefault();
                        onOpenBook(item.bookId);
                      }
                    }}
                    style={{ borderLeftColor: item.accentColor }}
                    className="hover-lift block rounded-[12px] border border-[var(--border)] border-l-4 bg-[var(--surface-2)] px-4 py-3 hover:border-[var(--accent)]"
                  >
                    <p className="font-serif text-[15px] leading-snug text-[var(--text)]">
                      {item.kind === "band" ? item.text : <>&ldquo;{item.text}&rdquo;</>}
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--muted)]">
                      {item.bookTitle} ·{" "}
                      <span className="font-semibold" style={{ color: item.accentColor }}>
                        {item.tag}
                      </span>
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
          )}
        </div>
        )}

        {/* Right column: Small Shelf of Recent Books + Private Vault Meter */}
        <div className="shadow-classic-card flex flex-col justify-between rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 min-w-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
              Recent books
            </p>
            <p className="mt-1 mb-4 text-xs text-[var(--muted)]">
              Select any spine to preview its cover and page before entering the reader.
            </p>

            <WoodBookcaseShelf
              books={recentBookcaseBooks}
              defaultPerRow={hasLeftAnalyticsCol ? 5 : 10}
              minShelves={1}
              onOpenBook={onOpenBook}
              onToggleFavourite={toggleBookFavourite}
            />
          </div>

          <div className="mt-6">
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text)]">Library Mastery</span>
                <span className="font-mono tabular-nums text-[var(--muted)]">
                  {books.filter((b) => (b.progressPercent ?? 0) >= 99).length} / {books.length} finished
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]">
                {books.filter((b) => (b.progressPercent ?? 0) > 0 && (b.progressPercent ?? 0) < 99).length}{" "}
                active books in progress across your desk.
              </p>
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
                  You reviewed {totalDue} study {totalDue === 1 ? "card" : "cards"} today.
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
                    {currentCard.bookTitle} · Card {Math.min(reviewedInModal + 1, totalDue)} of{" "}
                    {totalDue}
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
                    {currentCard.kind === "band" ? currentCard.text : <>&ldquo;{currentCard.text}&rdquo;</>}
                  </p>
                  {showAnswer && (
                    <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
                      Recall prompt: Explain this idea in your own words or apply it to today&apos;s notes.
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
