"use client";

import { Flame, Play, RotateCcw, Sparkles, Trophy, Zap } from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

type GameSpeed = "relaxed" | "standard" | "sprint";
type RoundPhase = "idle" | "showing" | "guessing" | "result";

const SPEED_OPTIONS: { id: GameSpeed; label: string; ms: number; hint: string }[] = [
  { id: "relaxed", label: "Relaxed", ms: 2500, hint: "2.5s" },
  { id: "standard", label: "Standard", ms: 1500, hint: "1.5s" },
  { id: "sprint", label: "Sprint", ms: 800, hint: "0.8s" },
];

const CURATED_WORDS = [
  "serendipity",
  "ephemeral",
  "luminous",
  "resilience",
  "paradox",
  "momentum",
  "solitude",
  "clarity",
  "eloquent",
  "synthesis",
  "cognition",
  "catalyst",
  "reverie",
  "halcyon",
  "veracity",
  "zenith",
  "nuance",
  "compass",
  "horizon",
  "cadence",
  "silhouette",
  "chronicle",
  "tapestry",
  "alchemy",
  "pragmatic",
  "steadfast",
  "equilibrium",
  "lantern",
  "monograph",
  "folio",
  "margin",
  "vellum",
  "odyssey",
  "prologue",
  "epilogue",
  "aphorism",
  "dialectic",
  "empirical",
  "insight",
  "focus",
  "rhythm",
  "mastery",
  "archive",
  "chapter",
  "manuscript",
  "annotate",
  "immerse",
  "contemplate",
  "perseverance",
  "tranquil",
  "vivid",
  "concise",
  "narrative",
  "metaphor",
  "symmetry",
  "spectrum",
  "velocity",
  "gravity",
  "horizon",
  "beacon",
  "ember",
  "timber",
  "parchment",
  "binding",
  "stanza",
  "sonnet",
  "lexicon",
  "syntax",
  "theorem",
  "axiom",
];

const STORAGE_KEY_GAME = "sankalp-word-game-v1";
const GAME_STATS_EVENT = "sankalp-word-game-change";

export interface SavedGameStats {
  currentStreak: number;
  bestStreak: number;
  totalSolved: number;
  totalRounds: number;
}

const EMPTY_GAME_STATS: SavedGameStats = {
  currentStreak: 0,
  bestStreak: 0,
  totalSolved: 0,
  totalRounds: 0,
};

let cachedGameRaw: string | null | undefined;
let cachedGameStats: SavedGameStats = EMPTY_GAME_STATS;

export function getWordGameStatsSnapshot(): SavedGameStats {
  if (typeof window === "undefined") return EMPTY_GAME_STATS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_GAME);
    if (raw === cachedGameRaw) return cachedGameStats;
    cachedGameRaw = raw;
    if (!raw) {
      cachedGameStats = EMPTY_GAME_STATS;
      return cachedGameStats;
    }
    const parsed = JSON.parse(raw) as Partial<SavedGameStats>;
    cachedGameStats = {
      currentStreak: Number(parsed.currentStreak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      totalSolved: Number(parsed.totalSolved) || 0,
      totalRounds: Number(parsed.totalRounds) || 0,
    };
    return cachedGameStats;
  } catch {
    return EMPTY_GAME_STATS;
  }
}

export function getServerWordGameStatsSnapshot(): SavedGameStats {
  return EMPTY_GAME_STATS;
}

export function subscribeWordGameStats(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onUpdate = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY_GAME) callback();
  };
  window.addEventListener(GAME_STATS_EVENT, onUpdate);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(GAME_STATS_EVENT, onUpdate);
    window.removeEventListener("storage", onStorage);
  };
}

export function WordFlashGameInline() {
  const [speed, setSpeed] = useState<GameSpeed>("standard");
  const [phase, setPhase] = useState<RoundPhase>("idle");
  const [targetWord, setTargetWord] = useState("");
  const [guess, setGuess] = useState("");
  const [wasCorrect, setWasCorrect] = useState(false);
  const stats = useSyncExternalStore(
    subscribeWordGameStats,
    getWordGameStatsSnapshot,
    getServerWordGameStatsSnapshot
  );
  const streak = stats.currentStreak;
  const [progressPct, setProgressPct] = useState(100);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const activeSpeed = useMemo(
    () => SPEED_OPTIONS.find((s) => s.id === speed) ?? SPEED_OPTIONS[1],
    [speed]
  );

  const wordPool = useMemo(() => Array.from(new Set(CURATED_WORDS)), []);

  function clearTimers() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    if (phase === "guessing") {
      inputRef.current?.focus();
    } else if (phase === "result") {
      nextBtnRef.current?.focus();
    }
  }, [phase]);

  function startRound() {
    clearTimers();
    const candidates = wordPool.filter((w) => w !== targetWord);
    const nextWord = candidates[Math.floor(Math.random() * candidates.length)] ?? wordPool[0];
    setTargetWord(nextWord);
    setGuess("");
    setWasCorrect(false);
    setProgressPct(100);
    setPhase("showing");

    const duration = activeSpeed.ms;
    const startedAt = Date.now();

    intervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgressPct(remaining);
    }, 30);

    timerRef.current = window.setTimeout(() => {
      clearTimers();
      setProgressPct(0);
      setPhase("guessing");
    }, duration);
  }

  function handleSubmitGuess(e: FormEvent) {
    e.preventDefault();
    if (phase !== "guessing") return;
    const normalizedGuess = guess.trim().toLowerCase();
    if (!normalizedGuess) return;

    const correct = normalizedGuess === targetWord.toLowerCase();
    const nextStreak = correct ? streak + 1 : 0;
    const nextStats: SavedGameStats = {
      currentStreak: nextStreak,
      bestStreak: Math.max(stats.bestStreak, nextStreak),
      totalSolved: stats.totalSolved + (correct ? 1 : 0),
      totalRounds: stats.totalRounds + 1,
    };

    setWasCorrect(correct);
    setPhase("result");

    try {
      window.localStorage.setItem(STORAGE_KEY_GAME, JSON.stringify(nextStats));
      window.dispatchEvent(new Event(GAME_STATS_EVENT));
    } catch {
      // Ignore storage quota issues
    }
  }

  const accuracyPct =
    stats.totalRounds > 0 ? Math.round((stats.totalSolved / stats.totalRounds) * 100) : 0;

  return (
    <main className="w-full space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Focus Training
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Word Flash
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Spot the flashed word before it vanishes and type it back to grow your streak.
          </p>
        </div>

        {/* Speed Selector */}
        <div
          role="group"
          aria-label="Flash duration"
          className="inline-flex rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-1"
        >
          {SPEED_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={phase === "showing"}
              onClick={() => setSpeed(opt.id)}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                speed === opt.id
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              {opt.label}{" "}
              <span className="font-mono text-[10px] opacity-80">({opt.hint})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="shadow-classic-card rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--eyebrow)]">
            <Flame className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Streak</span>
          </div>
          <p className="mt-1.5 font-serif text-2xl sm:text-3xl font-bold text-[var(--text)] tabular-nums">
            {streak}
          </p>
        </div>

        <div className="shadow-classic-card rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--eyebrow)]">
            <Trophy className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Best</span>
          </div>
          <p className="mt-1.5 font-serif text-2xl sm:text-3xl font-bold text-[var(--text)] tabular-nums">
            {stats.bestStreak}
          </p>
        </div>

        <div className="shadow-classic-card rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--eyebrow)]">
            <Zap className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Accuracy</span>
          </div>
          <p className="mt-1.5 font-serif text-2xl sm:text-3xl font-bold text-[var(--text)] tabular-nums">
            {stats.totalRounds > 0 ? `${accuracyPct}%` : "—"}
          </p>
        </div>
      </div>

      {/* Main Arena Card */}
      <div className="shadow-classic-card flex min-h-[280px] flex-col items-center justify-center rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 text-center">
        {phase === "idle" && (
          <div className="max-w-md space-y-4">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
              Ready to test your eye-span?
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--muted)]">
              A word will appear for{" "}
              <strong className="text-[var(--text)]">{activeSpeed.hint}</strong>. Memorize it at a
              glance and type it in to build your streak.
            </p>
            <button
              type="button"
              onClick={startRound}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--accent)] px-6 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
            >
              <Play className="h-4 w-4" />
              <span>Start Word Flash</span>
            </button>
          </div>
        )}

        {phase === "showing" && (
          <div className="w-full max-w-md space-y-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--eyebrow)]">
              Focus on the word
            </p>
            <p className="font-serif text-4xl sm:text-5xl font-bold tracking-wide text-[var(--text)] select-none">
              {targetWord}
            </p>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-75 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {phase === "guessing" && (
          <form onSubmit={handleSubmitGuess} className="w-full max-w-sm space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
              What word did you see?
            </p>
            <input
              ref={inputRef}
              type="text"
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Type the word..."
              className="min-h-[48px] w-full rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-center font-serif text-xl font-semibold text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="submit"
                disabled={!guess.trim()}
                className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                Check Answer
              </button>
              <button
                type="button"
                onClick={startRound}
                title="New word"
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-semibold text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {phase === "result" && (
          <div className="max-w-sm space-y-4">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                wasCorrect
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]"
              }`}
            >
              {wasCorrect ? `Correct! Streak: ${streak}` : "Streak reset to 0"}
            </span>

            <div>
              <p className="text-xs text-[var(--muted)]">The word was</p>
              <p className="mt-1 font-serif text-3xl sm:text-4xl font-bold text-[var(--text)]">
                {targetWord}
              </p>
              {!wasCorrect && guess.trim() && (
                <p className="mt-1 text-xs text-[var(--muted)]">
                  You typed: <span className="font-mono">{guess.trim()}</span>
                </p>
              )}
            </div>

            <button
              ref={nextBtnRef}
              type="button"
              onClick={startRound}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] bg-[var(--accent)] px-6 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
            >
              <Play className="h-4 w-4" />
              <span>Next Word</span>
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
