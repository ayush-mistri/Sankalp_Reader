"use client";

import { CheckCircle2, Layers, Mail, RotateCcw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

interface FlashcardItem {
  id: string;
  deck: string;
  tag: "Idea" | "Quote" | "Doubt" | "Vocabulary";
  question: string;
  clozeWord: string;
  answer: string;
  bookTitle: string;
  isWeak?: boolean;
}

const DEMO_CARDS: FlashcardItem[] = [
  {
    id: "1",
    deck: "Atomic Habits",
    tag: "Idea",
    question: "Habits are the compound interest of self-improvement.",
    clozeWord: "compound interest",
    answer: "Small 1% improvements every day compound into massive long-term gains.",
    bookTitle: "Atomic Habits",
  },
  {
    id: "2",
    deck: "Stoicism",
    tag: "Quote",
    question: "You have power over your mind—not outside events.",
    clozeWord: "your mind",
    answer: "Focus only on what lies within your control: your choices and responses.",
    bookTitle: "Meditations",
    isWeak: true,
  },
  {
    id: "3",
    deck: "Vocabulary",
    tag: "Vocabulary",
    question: "Equanimity (noun) — encountered in Letters from a Stoic",
    clozeWord: "Equanimity",
    answer: "Mental calmness, composure, and evenness of temper in difficult situations.",
    bookTitle: "Letters from a Stoic",
    isWeak: true,
  },
  {
    id: "4",
    deck: "Atomic Habits",
    tag: "Idea",
    question: "You do not rise to the level of your goals. You fall to the level of your systems.",
    clozeWord: "systems",
    answer: "Your daily routines determine outcomes far more than ambition alone.",
    bookTitle: "Atomic Habits",
  },
];

export function FlashcardsContentInline() {
  const [selectedDeck, setSelectedDeck] = useState("All Due");
  const [clozeMode, setClozeMode] = useState(false);
  const [examMode, setExamMode] = useState(false);
  const [examDate, setExamDate] = useState("2026-12-30");
  const [emailReminder, setEmailReminder] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [completed, setCompleted] = useState(false);

  const decks = ["All Due", "Atomic Habits", "Stoicism", "Vocabulary", "Weak Cards"];

  const filteredCards = useMemo(() => {
    return DEMO_CARDS.filter((c) => {
      if (selectedDeck === "Weak Cards") return Boolean(c.isWeak);
      if (selectedDeck !== "All Due") return c.deck === selectedDeck;
      return true;
    });
  }, [selectedDeck]);

  const currentCard = filteredCards[currentIndex] ?? filteredCards[0];

  function handleSelectDeck(deck: string) {
    setSelectedDeck(deck);
    setCurrentIndex(0);
    setIsFlipped(false);
    setCompleted(false);
  }

  function handleRate() {
    setIsFlipped(false);
    if (currentIndex < filteredCards.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      setCompleted(true);
    }
  }

  function renderQuestion(card: FlashcardItem) {
    if (!clozeMode || isFlipped || !card.question.includes(card.clozeWord)) {
      return card.question;
    }
    const parts = card.question.split(card.clozeWord);
    return (
      <>
        {parts[0]}
        <span className="rounded bg-[var(--accent)]/20 px-2 py-0.5 font-mono text-sm text-[var(--accent)]">
          [ ... ]
        </span>
        {parts.slice(1).join(card.clozeWord)}
      </>
    );
  }

  return (
    <main className="w-full space-y-6">
      {/* Header + Email Reminder */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Spaced Recall
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Flashcards &amp; Revision
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            SM-2 spaced repetition · Free plan uses 3 of 3 decks.
          </p>
        </div>

        <label className="shadow-classic-card inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text)]">
          <Mail className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Daily email reminder</span>
          <input
            type="checkbox"
            checked={emailReminder}
            onChange={(e) => setEmailReminder(e.target.checked)}
            className="accent-[var(--accent)]"
          />
        </label>
      </div>

      {/* Decks + Modes */}
      <div className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {decks.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleSelectDeck(d)}
              className={`min-h-[36px] rounded-full border px-3.5 text-xs font-semibold ${
                selectedDeck === d
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setClozeMode((v) => !v)}
            aria-pressed={clozeMode}
            className={`min-h-[36px] rounded-[8px] border px-3.5 text-xs font-semibold ${
              clozeMode
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]"
            }`}
          >
            Cloze Mode
          </button>
          <button
            type="button"
            onClick={() => setExamMode((v) => !v)}
            aria-pressed={examMode}
            className={`min-h-[36px] rounded-[8px] border px-3.5 text-xs font-semibold ${
              examMode
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]"
            }`}
          >
            Exam Mode
          </button>
        </div>
      </div>

      {examMode && (
        <div className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-xs">
          <span className="font-medium text-[var(--text)]">
            Exam Mode active — prioritizing Weak Cards and key tags before your exam date:
          </span>
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--text)]"
          />
        </div>
      )}

      {/* Full-screen Balanced Layout: Active Study Card + Deck Context Rail */}
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] items-start">
        {completed ? (
          <div className="shadow-classic-card space-y-4 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
            <CheckCircle2 className="mx-auto h-11 w-11 text-[var(--accent)]" strokeWidth={1.75} />
            <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
              Session complete
            </h2>
            <p className="text-sm text-[var(--muted)]">
              You reviewed {filteredCards.length} cards in {selectedDeck}.
            </p>
            <button
              type="button"
              onClick={() => handleSelectDeck(selectedDeck)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Review again
            </button>
          </div>
        ) : currentCard ? (
          <div
            key={currentCard.id}
            className="panel-enter shadow-classic-hero space-y-6 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8"
          >
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                <Layers className="h-3.5 w-3.5" />
                {currentCard.bookTitle} · {currentCard.tag}
              </span>
              <span className="font-mono tabular-nums">
                Card {currentIndex + 1} of {filteredCards.length}
              </span>
            </div>

            <div className="min-h-[140px] flex items-center rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-6">
              <p className="font-serif text-xl sm:text-2xl leading-relaxed text-[var(--text)]">
                {renderQuestion(currentCard)}
              </p>
            </div>

            {isFlipped && (
              <div className="panel-enter space-y-1.5 rounded-[14px] border border-[var(--accent)]/40 bg-[var(--surface-2)] p-5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Answer / Note
                </p>
                <p className="text-sm leading-relaxed text-[var(--text)]">{currentCard.answer}</p>
              </div>
            )}

            {!isFlipped ? (
              <button
                type="button"
                onClick={() => setIsFlipped(true)}
                className="inline-flex min-h-[46px] w-full items-center justify-center rounded-[12px] bg-[var(--accent)] text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                Show answer
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Again", sub: "1 min" },
                  { label: "Hard", sub: "12 hrs" },
                  { label: "Good", sub: "1 day" },
                  { label: "Easy", sub: "4 days" },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={handleRate}
                    className="flex min-h-[50px] flex-col items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                  >
                    <span>{btn.label}</span>
                    <span className="text-[10px] opacity-80">{btn.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Deck Archival Card & SM-2 Breakdown */}
        <aside className="shadow-classic-card space-y-5 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="shadow-classic-photo overflow-hidden rounded-[14px] border border-[var(--border)]">
            <img
              src="/images/notes-cards.jpg"
              alt="Archival cream index flashcards and fountain pen on dark slate"
              className="aspect-[16/10] h-auto w-full object-cover"
            />
          </div>

          <div className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              Deck Queue Overview
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                <p className="text-[var(--muted)]">Selected Deck</p>
                <p className="mt-1 font-serif text-base font-semibold text-[var(--text)]">
                  {selectedDeck}
                </p>
              </div>
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                <p className="text-[var(--muted)]">Cards Remaining</p>
                <p className="mt-1 font-serif text-base font-semibold text-[var(--accent)] tabular-nums">
                  {completed ? 0 : Math.max(0, filteredCards.length - currentIndex)}
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Toggle <strong className="text-[var(--text)]">Cloze Mode</strong> to mask key concepts
              for active recall, or <strong className="text-[var(--text)]">Exam Mode</strong> to
              prioritize weak passages ahead of a deadline.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
