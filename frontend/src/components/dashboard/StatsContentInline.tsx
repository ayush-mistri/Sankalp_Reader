"use client";

import { Clock, Pause, Play, RotateCcw, Target, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";

// 12 weeks x 7 days heat map levels (0..3)
const HEATMAP_DATA = [
  0, 1, 2, 1, 3, 2, 0,
  1, 2, 2, 3, 1, 0, 1,
  2, 3, 1, 2, 2, 1, 0,
  1, 1, 2, 3, 3, 2, 1,
  0, 2, 2, 1, 2, 3, 2,
  1, 2, 3, 2, 2, 1, 1,
  2, 1, 2, 3, 2, 2, 1,
  1, 2, 3, 3, 2, 1, 2,
  2, 2, 1, 2, 3, 2, 1,
  1, 3, 2, 2, 1, 2, 2,
  2, 2, 3, 2, 3, 1, 2,
  1, 2, 2, 3, 2, 2, 3,
];

function heatColor(level: number) {
  switch (level) {
    case 3:
      return "bg-[var(--accent)]";
    case 2:
      return "bg-[var(--accent-emerald)]";
    case 1:
      return "bg-[var(--heat-1)] border border-[var(--border)]";
    default:
      return "bg-[var(--surface-2)] border border-[var(--border)]";
  }
}

export function StatsContentInline() {
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const [totalPages, setTotalPages] = useState(306);
  const [currentPage, setCurrentPage] = useState(27);
  const [targetDays, setTargetDays] = useState(30);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const remainingPages = Math.max(0, totalPages - currentPage);
  const dailyTarget = Math.max(1, Math.ceil(remainingPages / Math.max(1, targetDays)));
  const readingSpeedPph = 32;
  const hoursLeft = (remainingPages / readingSpeedPph).toFixed(1);

  return (
    <main className="w-full space-y-6">
      <div className="border-b border-[var(--border)] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Cadence &amp; Focus
        </p>
        <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
          Stats &amp; Study Habits
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Track your reading pace, revision accuracy, and daily focus targets.
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Reading time", value: "4h 20m", sub: "This week" },
          { label: "Pages per day", value: "14.3", sub: "7-day average" },
          { label: "Revision accuracy", value: "92%", sub: "SM-2 reviews" },
          { label: "Reading speed", value: `${readingSpeedPph} p/hr`, sub: `~${hoursLeft}h left in book` },
        ].map((m) => (
          <div
            key={m.label}
            className="shadow-classic-card hover-lift rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              {m.label}
            </p>
            <p className="mt-1.5 font-serif text-3xl font-bold text-[var(--text)] tabular-nums">
              {m.value}
            </p>
            <p className="mt-1 text-xs text-[var(--accent)]">{m.sub}</p>
          </div>
        ))}
      </div>

      {/* Calendar Heat Map */}
      <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-serif text-lg font-semibold text-[var(--text)]">
            <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
            Reading Calendar (Last 12 Weeks)
          </h2>
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
            5-day active streak
          </span>
        </div>

        <div className="grid grid-flow-col grid-rows-7 gap-2 overflow-x-auto py-1">
          {HEATMAP_DATA.map((lvl, idx) => (
            <span
              key={idx}
              title={`Day ${idx + 1}`}
              className={`h-4 w-4 rounded-[4px] ${heatColor(lvl)}`}
            />
          ))}
        </div>
      </section>

      {/* Focus Timer + Reading Plan */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[var(--accent)]">
            <Clock className="h-4 w-4" />
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              Focus Timer (Pomodoro)
            </h2>
          </div>

          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] py-7 text-center">
            <span className="font-serif text-5xl font-bold text-[var(--text)] tabular-nums">
              {mins}:{secs}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? "Pause" : "Start Session"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(25 * 60);
              }}
              aria-label="Reset timer"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        <section className="shadow-classic-card flex flex-col justify-between space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div>
            <div className="flex items-center gap-2 text-[var(--accent)]">
              <Target className="h-4 w-4" />
              <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                Reading Goal Calculator
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
              <label className="space-y-1.5">
                <span className="font-semibold text-[var(--muted)]">Total pages</span>
                <input
                  type="number"
                  min={1}
                  value={totalPages}
                  onChange={(e) => setTotalPages(Number(e.target.value))}
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="font-semibold text-[var(--muted)]">Current</span>
                <input
                  type="number"
                  min={0}
                  value={currentPage}
                  onChange={(e) => setCurrentPage(Number(e.target.value))}
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="font-semibold text-[var(--muted)]">Days</span>
                <input
                  type="number"
                  min={1}
                  value={targetDays}
                  onChange={(e) => setTargetDays(Number(e.target.value))}
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)]"
                />
              </label>
            </div>
          </div>

          <div
            className="rounded-[14px] border border-[var(--border)] p-4 text-[#F2EFE9]"
            style={{
              background:
                "linear-gradient(135deg, var(--featured-grad-from), var(--featured-grad-to))",
            }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4A359]">
              Daily reading target
            </p>
            <p className="mt-1 font-serif text-2xl font-bold tabular-nums">
              {dailyTarget} pages / day
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
