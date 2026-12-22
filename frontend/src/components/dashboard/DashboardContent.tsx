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
import { useScrollLock } from "@/lib/useScrollLock";
import {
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
import {
  getServerWordGameStatsSnapshot,
  getWordGameStatsSnapshot,
  subscribeWordGameStats,
} from "@/components/dashboard/WordFlashGameInline";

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

export function DashboardContent({
  onOpenBook,
  onGoToLibrary,
  onGoToGame,
}: {
  onOpenBook?: (bookId: string) => void;
  onGoToLibrary?: () => void;
  onGoToGame?: () => void;
}) {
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
  const gameStats = useSyncExternalStore(
    subscribeWordGameStats,
    getWordGameStatsSnapshot,
    getServerWordGameStatsSnapshot
  );
  const gameAccuracyPct =
    gameStats.totalRounds > 0
      ? Math.round((gameStats.totalSolved / gameStats.totalRounds) * 100)
      : 0;

  const [reviewOpen, setReviewOpen] = useState(false);
  useScrollLock(reviewOpen);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [reviewedInModal, setReviewedInModal] = useState(0);
  const [practiceAgain, setPracticeAgain] = useState(false);
  const [chartMode, setChartMode] = useState<"pages" | "minutes" | "wpm">("pages");
  const [chartRange, setChartRange] = useState<"week" | "month">("week");
  const [streakRange, setStreakRange] = useState<"7d" | "30d">("30d");

  const metrics = useMemo(() => computeReadingMetrics(stats), [stats]);
  const { prefs: workspacePrefs } = useWorkspacePrefs();
  const isReaderMode = workspacePrefs.mode === "reader";
  const showFlashcards = workspacePrefs.features.flashcardsRevision;
  const showSpeedStats = workspacePrefs.features.speedStats;
  const showReadingStreak = workspacePrefs.features.dashboardStreak;
  const showDailyGoal = workspacePrefs.features.dashboardGoal;
  const showDeepFocus = workspacePrefs.features.dashboardFocus;
  const showWordFlashCard = workspacePrefs.features.dashboardWordFlash;
  const showRecentBooks = workspacePrefs.features.dashboardRecentBooks;
  const hasLeftAnalyticsCol = showSpeedStats;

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
    if (!hydrated) return [];
    return collectLibraryStudyFeed(books);
  }, [hydrated, books]);

  const revisionDeck = useMemo(() => {
    const flashcards = studyFeed.filter((item) => item.isFlashcard || item.kind === "highlight");
    return flashcards.slice(0, 8);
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

  // Weekly / Monthly chart scale
  const chartDays = chartRange === "month" ? metrics.monthDays : metrics.weekDays;
  const chartValues = chartDays.map((d) =>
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
    <main className="w-full space-y-3.5 sm:space-y-5">
      {/* 1. Dynamic Greeting + Personalized Coaching Brief */}
      <div className="flex flex-wrap items-end justify-between gap-2.5 sm:gap-4 border-b border-[var(--border)] pb-3.5 sm:pb-5">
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
                Finish your daily goal ({pagesRemaining} {pagesRemaining === 1 ? "page" : "pages"} left) to lock Day{" "}
                {metrics.currentStreakDays + 1} of your streak
                {showSpeedStats
                  ? ` (~${estMinutesLeft} min at ${metrics.activeWpm > 0 ? metrics.activeWpm : stats.targetWpm} WPM).`
                  : "."}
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

        {showFlashcards && (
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
        )}
      </div>

      {/* 2. Continue Reading Hero + Right Feature Card (Revision or Reading Streak) */}
      <div className="grid gap-3.5 sm:gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div
          className="panel-enter hover-lift shadow-classic-card relative grid grid-cols-[1fr_88px] items-center gap-3.5 sm:gap-5 overflow-hidden rounded-[16px] sm:rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-[1fr_124px] md:grid-cols-[1fr_132px] lg:grid-cols-[1fr_148px] xl:grid-cols-[1fr_156px] sm:p-6"
          style={{
            backgroundImage:
              "radial-gradient(circle at top right, rgba(212, 163, 89, 0.14), transparent 58%)",
          }}
        >
          <div className="flex h-full min-w-0 flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                  Continue reading
                </span>
                {featuredBook?.hasRibbon && featuredBook?.ribbonMode === "pinned" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#B83A3A]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B83A3A] dark:text-[#FCA5A5]">
                    Ribbon · {featuredBook.ribbonLabel ?? "Marked"}
                  </span>
                )}
              </div>

              <h2 className="mt-2 font-serif text-lg sm:text-2xl lg:text-[26px] font-semibold leading-snug text-[var(--text)] line-clamp-2">
                {featuredBook ? featuredBook.title : "No books on your desk yet"}
              </h2>
              {featuredBook ? (
                <>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {featuredBook.author || "Personal Volume"} ·{" "}
                    <span className="font-mono font-medium text-[var(--text)]">
                      {featuredBook.format.toUpperCase()}
                    </span>{" "}
                    · {featuredBook.progressPercent ?? 0}% complete
                    {hydrated
                      ? ` · ${formatRelativeReadDate(featuredBook.lastOpenedAt, featuredBook.lastRead)}`
                      : ""}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted)]">
                    <span className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--border)]/70 bg-[var(--surface-2)] px-2 py-0.5">
                      <Sparkles className="h-3 w-3 text-[var(--eyebrow)]" />
                      {featuredBook.highlightsCount ?? 0} notes
                    </span>
                    {(featuredBook.stickyBandsCount ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--border)]/70 bg-[var(--surface-2)] px-2 py-0.5">
                        <Tag className="h-3 w-3 text-[var(--accent)]" />
                        {featuredBook.stickyBandsCount} sticky{" "}
                        {featuredBook.stickyBandsCount === 1 ? "band" : "bands"}
                      </span>
                    )}
                    {featuredBook.currentPage && featuredBook.totalPages ? (
                      <span className="inline-flex items-center rounded-[7px] border border-[var(--border)]/70 bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px]">
                        p. {featuredBook.currentPage}/{featuredBook.totalPages}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 sm:mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                      style={{ width: `${Math.max(4, featuredBook.progressPercent ?? 0)}%` }}
                    />
                  </div>
                </>
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                  Your reading space is clean. Open Library to upload your first PDF, EPUB, or TXT book.
                </p>
              )}
            </div>

            <div className="mt-3.5 sm:mt-5 flex flex-wrap items-center gap-2">
              {featuredBook ? (
                <Link
                  href={`/reader/${encodeURIComponent(featuredBook.id)}`}
                  onClick={(e) => {
                    if (onOpenBook) {
                      e.preventDefault();
                      onOpenBook(featuredBook.id);
                    }
                  }}
                  className="inline-flex min-h-[38px] sm:min-h-[42px] w-fit items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 sm:px-5 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
                >
                  <BookOpen className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>{(featuredBook.progressPercent ?? 0) > 0 ? "Resume reading" : "Open book"}</span>
                </Link>
              ) : (
                <Link
                  href="/dashboard?tab=library"
                  onClick={(e) => {
                    if (onGoToLibrary) {
                      e.preventDefault();
                      onGoToLibrary();
                    }
                  }}
                  className="inline-flex min-h-[38px] sm:min-h-[42px] w-fit items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 sm:px-5 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
                >
                  <BookOpen className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>Go to Library</span>
                </Link>
              )}
            </div>
          </div>

          <div className="photo-zoom shadow-classic-photo relative overflow-hidden rounded-[10px] sm:rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] justify-self-end w-full max-w-[156px]">
            <img
              src={featuredBook?.coverDataUrl || "/images/hero-desk.jpg"}
              alt={
                featuredBook?.coverDataUrl
                  ? `${featuredBook.title} cover`
                  : "Open book and brass fountain pen on study desk"
              }
              className={`aspect-[3/4] h-auto w-full ${
                featuredBook?.coverDataUrl ? "object-contain bg-[var(--surface-2)]" : "object-cover object-center"
              }`}
            />
            <span className="absolute bottom-1.5 right-1.5 rounded-[6px] bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
              {featuredBook?.format.toUpperCase() ?? "PDF"}
            </span>
          </div>
        </div>

        {showFlashcards ? (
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
        ) : showReadingStreak ? (
          <div
            className="panel-enter card-stagger-1 hover-lift shadow-classic-card flex flex-col justify-between rounded-[16px] sm:rounded-[20px] border border-[#D4A359]/45 p-4 sm:p-6 text-[#FAF7F0]"
            style={{
              background: "linear-gradient(135deg, var(--featured-grad-from), var(--featured-grad-to))",
            }}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E2B365]">
                  <Flame className="h-3.5 w-3.5 text-[#FBBF24]" />
                  Reading streak
                </span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-full bg-white/10 p-0.5 font-mono text-[10px] font-semibold">
                    {(["7d", "30d"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setStreakRange(r)}
                        className={`rounded-full px-2 py-0.5 uppercase transition-colors ${
                          streakRange === r
                            ? "bg-[#E2B365] text-[#0E1612]"
                            : "text-[#D2DDD6] hover:text-white"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#E2B365] tabular-nums">
                    Best {metrics.bestStreakDays}d
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="font-serif text-4xl sm:text-[42px] font-bold leading-none text-[#FAF7F0] tabular-nums">
                  {metrics.currentStreakDays}
                </span>
                <span className="text-sm text-[#D2DDD6]">
                  {metrics.currentStreakDays === 1 ? "consecutive day" : "consecutive days"}
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-[#D2DDD6]">
                {metrics.todayGoalDone
                  ? "Daily goal complete — today's streak is locked in!"
                  : `Finish your daily goal (${pagesRemaining} more ${pagesRemaining === 1 ? "page" : "pages"}) to earn today's streak.`}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-white/10">
              {streakRange === "30d" ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-10 gap-1 sm:gap-1.5" aria-label="30-day streak chart">
                    {metrics.monthDays.map((d) => {
                      const active = d.pagesRead >= dailyGoalPages;
                      return (
                        <span
                          key={d.date}
                          title={`${d.shortDate || d.label}: ${d.pagesRead} / ${dailyGoalPages} pages`}
                          className={`flex h-6 items-center justify-center rounded-[6px] font-mono text-[9px] font-semibold transition-all ${
                            active
                              ? "bg-[#E2B365] text-[#0E1612] shadow-sm"
                              : d.isToday
                              ? "border border-dashed border-[#E2B365] text-[#E2B365]"
                              : "border border-white/10 bg-white/5 text-[#D2DDD6]/65"
                          }`}
                        >
                          {d.label || "·"}
                        </span>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#D2DDD6]/85">
                    <span>Last 30 days</span>
                    <span className="tabular-nums">
                      {metrics.monthDays.filter((d) => d.pagesRead >= dailyGoalPages).length} / 30 active days
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-1.5" aria-label="7-day habit tracker">
                  {metrics.weekDays.map((d) => {
                    const active = d.pagesRead >= dailyGoalPages;
                    return (
                      <div key={d.date} className="flex flex-col items-center gap-1">
                        <span
                          title={`${d.label}: ${d.pagesRead} / ${dailyGoalPages} pages`}
                          className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full font-mono text-[10px] font-semibold transition-all ${
                            active
                              ? "bg-[#E2B365] text-[#0E1612] shadow-sm"
                              : d.isToday
                              ? "border-2 border-dashed border-[#E2B365] text-[#E2B365]"
                              : "border border-white/15 bg-white/5 text-[#D2DDD6]/75"
                          }`}
                        >
                          {d.label.slice(0, 1)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* 3. Self-Improvement Metrics: Reading Speed Gauge + Daily Goal + Deep Focus + Word Flash Streak */}
      <div
        className={`grid grid-cols-2 gap-2.5 sm:gap-4 ${
          showSpeedStats
            ? showFlashcards
              ? "xl:grid-cols-5"
              : "lg:grid-cols-4"
            : ""
        }`}
      >
        {showSpeedStats && (
          <div className="panel-enter card-stagger-1 hover-lift shadow-classic-card flex flex-col justify-between rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.12em] text-[var(--eyebrow)]">
              <Gauge className="h-3.5 w-3.5 shrink-0" />
              <span className="lg:hidden">Speed</span>
              <span className="hidden lg:inline">Reading speed</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 sm:px-2 py-0.5 font-mono text-[9px] sm:text-[10px] font-semibold ${
                metrics.wpmDeltaPct >= 0
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--surface-2)] text-[var(--muted)]"
              }`}
            >
              <TrendingUp className="h-2.5 w-2.5 shrink-0" />
              {metrics.wpmDeltaPct > 0
                ? `+${metrics.wpmDeltaPct}% today`
                : metrics.wpmDeltaPct < 0
                ? `${metrics.wpmDeltaPct}% steady`
                : metrics.pagesPerHour > 0
                ? `${metrics.pagesPerHour} p/hr`
                : `Target ${stats.targetWpm}`}
            </span>
          </div>

          <div className="mt-2.5 flex flex-col items-start gap-2 lg:flex-row lg:items-center lg:gap-3.5">
            <svg viewBox="0 0 112 68" className="h-12 w-20 sm:h-14 sm:w-24 shrink-0" aria-hidden="true">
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

            <div className="min-w-0 w-full">
              <p className="font-serif text-sm sm:text-base font-semibold text-[var(--text)] leading-snug">
                {paceTier.label}
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] leading-snug text-[var(--muted)]">
                {paceTier.hint}
              </p>
            </div>
          </div>
        </div>
        )}

        {/* Card B: Customizable Daily Goal Ring */}
        {showDailyGoal && (
        <div className="panel-enter card-stagger-2 hover-lift shadow-classic-card flex flex-col justify-between rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.12em] text-[var(--eyebrow)]">
              <Target className="h-3.5 w-3.5 shrink-0" />
              Daily goal
            </span>
            <span className="whitespace-nowrap font-mono text-[9px] sm:text-[10px] font-semibold text-[var(--muted)] tabular-nums">
              {pagesRemaining === 0 ? "Goal met" : `${pagesRemaining} left`}
            </span>
          </div>

          <div className="mt-2.5 flex flex-col items-start gap-2 lg:flex-row lg:items-center lg:gap-3.5">
            <svg width="58" height="58" viewBox="0 0 52 52" aria-hidden="true" className="h-11 w-11 sm:h-14 sm:w-14 shrink-0">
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

            <div className="min-w-0 w-full lg:flex-1">
              <p className="font-serif text-base sm:text-xl font-semibold text-[var(--text)] tabular-nums">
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
        )}

        {/* Card C: Reading Streak (only in KPI row when Study mode uses the right hero slot for Revision) */}
        {showFlashcards && (
        <div className="panel-enter card-stagger-3 hover-lift shadow-classic-card flex flex-col justify-between rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-5">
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
              const active = d.pagesRead >= dailyGoalPages;
              return (
                <div key={d.date} className="flex flex-col items-center gap-1">
                  <span
                    title={`${d.label}: ${d.pagesRead} / ${dailyGoalPages} pages`}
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
        )}

        {/* Card D: Focus Time & Active Study Capture */}
        {showDeepFocus && (
          <div className="panel-enter card-stagger-3 hover-lift shadow-classic-card flex flex-col justify-between rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-5">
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

        {/* Card E: Word Flash Game Stats */}
        {showWordFlashCard && (
        <div className="panel-enter card-stagger-3 hover-lift shadow-classic-card flex flex-col justify-between rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.12em] text-[var(--eyebrow)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
              Word flash
            </span>
          </div>

          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <div>
              <p className="font-serif text-2xl font-bold text-[var(--text)] tabular-nums">
                {gameStats.bestStreak}
              </p>
              <p className="text-[11px] text-[var(--muted)]">Best streak</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                {gameStats.totalRounds > 0 ? `${gameAccuracyPct}%` : "—"}
              </p>
              <p className="text-[10px] text-[var(--muted)]">Accuracy</p>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-[var(--border)]/70 pt-2 text-[11px]">
            {onGoToGame && (
              <button
                type="button"
                onClick={onGoToGame}
                className="cursor-pointer font-semibold text-[var(--accent)] hover:underline"
              >
                Play →
              </button>
            )}
          </div>
        </div>
        )}
      </div>

      {/* 4. Interactive 7-Day Activity Analytics + Recent Books & Vault Storage */}
      {(hasLeftAnalyticsCol || showRecentBooks) && (
      <div className={hasLeftAnalyticsCol && showRecentBooks ? "grid gap-5 lg:grid-cols-[1.25fr_1fr]" : "grid gap-5"}>
        {/* Left column stack: Weekly Activity Chart */}
        {hasLeftAnalyticsCol && (
        <div className="space-y-5 min-w-0">
          {showSpeedStats && (
          <div className="panel-enter shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                  {chartRange === "month" ? "Monthly rhythm" : "Weekly rhythm"}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {chartMode === "pages"
                    ? `${chartRange === "month" ? metrics.monthPages : metrics.weekPages} pages across the last ${chartRange === "month" ? 30 : 7} days`
                    : chartMode === "minutes"
                    ? `${chartRange === "month" ? metrics.monthMinutes : metrics.weekMinutes} focus minutes across the last ${chartRange === "month" ? 30 : 7} days`
                    : `Target reading pace: ${stats.targetWpm} WPM`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-[9px] border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: "week", label: "7D" },
                      { id: "month", label: "30D" },
                    ] as const
                  ).map((range) => (
                    <button
                      key={range.id}
                      type="button"
                      onClick={() => setChartRange(range.id)}
                      className={`rounded-[7px] px-2 py-1 font-mono transition-colors ${
                        chartRange === range.id
                          ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {range.label}
                    </button>
                  ))}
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

              <div
                className={`flex h-40 items-end justify-between ${
                  chartRange === "month" ? "gap-0.5 sm:gap-1" : "gap-1.5 sm:gap-3"
                }`}
              >
                {chartDays.map((d, idx) => {
                  const val = chartValues[idx];
                  const barPct = val > 0 ? Math.max(8, Math.min(100, Math.round((val / chartMax) * 100))) : 4;
                  const metGoal = val >= chartGoalLine && val > 0;
                  const showMonthTick = chartRange === "week" || d.isToday || idx === 0 || idx % 6 === 0;
                  return (
                    <div key={d.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                      {chartRange === "week" && (
                        <span className="font-mono text-[10px] font-medium text-[var(--muted)] tabular-nums">
                          {val > 0 ? val : "·"}
                        </span>
                      )}
                      <div className="flex h-24 w-full items-end">
                        <div
                          title={`${d.label}${d.shortDate ? `, ${d.shortDate}` : ""}: ${d.pagesRead} pages · ${d.minutesRead}m · ${d.wpm || metrics.overallWpm} WPM`}
                          className={`w-full ${chartRange === "month" ? "rounded-t-[3px]" : "rounded-t-[7px]"} transition-all duration-300 ${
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
                      <div className="flex h-7 flex-col items-center justify-start leading-tight">
                        {showMonthTick ? (
                          <>
                            <span
                              className={`font-medium ${
                                chartRange === "month" ? "text-[9px] sm:text-[10px]" : "text-[11px]"
                              } ${
                                d.isToday ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"
                              }`}
                            >
                              {d.isToday ? "Today" : chartRange === "month" ? d.shortDate || d.label : d.label}
                            </span>
                            {chartRange === "week" && d.shortDate && (
                              <span className="whitespace-nowrap font-mono text-[9px] text-[var(--muted)]/80">
                                {d.shortDate}
                              </span>
                            )}
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          )}
        </div>
        )}

        {/* Right column: Small Shelf of Recent Books + Private Vault Meter */}
        {showRecentBooks && (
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
        </div>
        )}
      </div>
      )}

      {/* SM-2 Today's Revision Modal */}
      {reviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setReviewOpen(false)}
          className="backdrop-enter fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/60 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="dialog-enter shadow-classic-hero w-full max-w-md cursor-default rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6"
          >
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
