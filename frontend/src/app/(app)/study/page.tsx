"use client";

import Link from "next/link";
import { ArrowLeft, Pause, Play, RotateCcw, Target, Timer } from "lucide-react";
import { useEffect, useState } from "react";

export default function StudyToolsPage() {
  // Pomodoro Focus Timer (25 min = 1500s)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  // Chapter Summaries ("What I learned")
  const [chapterTitle, setChapterTitle] = useState("Chapter 1: The Surprising Power of Atomic Habits");
  const [learnedText, setLearnedText] = useState("");
  const [summaries, setSummaries] = useState<{ chapter: string; text: string }[]>([]);

  // Exam Mode
  const [examDate, setExamDate] = useState("2026-12-30");
  const [selectedTags, setSelectedTags] = useState<string[]>(["Idea", "Doubt"]);

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function handleSaveSummary() {
    if (!learnedText.trim()) return;
    setSummaries((prev) => [{ chapter: chapterTitle, text: learnedText.trim() }, ...prev]);
    setLearnedText("");
  }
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

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F3D2A]">
      <header className="sticky top-0 z-40 h-16 border-b border-[#D3E8DA] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full w-[80%] max-w-[1680px] items-center justify-between max-[860px]:w-full max-[860px]:px-5">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            Back
          </Link>
          <span className="font-serif text-lg font-semibold">Study Tools</span>
          <div className="w-16" />
        </div>
      </header>

      <main className="mx-auto grid max-w-4xl gap-6 px-5 py-8 md:grid-cols-2">
        {/* Pomodoro Focus Timer */}
        <section className="rounded-[20px] border border-[#D3E8DA] bg-[#F3FAF5] p-6 space-y-5">
          <div className="flex items-center gap-2 text-[#14804A]">
            <Timer className="h-5 w-5" strokeWidth={1.75} />
            <h1 className="font-serif text-xl font-semibold text-[#0F3D2A]">Focus Timer</h1>
          </div>

          <div className="rounded-[16px] border border-[#D3E8DA] bg-[#FFFFFF] py-8 text-center">
            <span className="font-serif text-5xl font-bold tracking-tight text-[#0F3D2A]">
              {mins}:{secs}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#14804A] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? "Pause" : "Start Focus"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(25 * 60);
              }}
              aria-label="Reset timer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] border border-[#D3E8DA] bg-[#FFFFFF] text-[#0F3D2A]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Reading Plan Calculator */}
        <section className="rounded-[20px] border border-[#D3E8DA] bg-[#FFFFFF] p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#14804A]">
            <Target className="h-5 w-5" strokeWidth={1.75} />
            <h2 className="font-serif text-xl font-semibold text-[#0F3D2A]">Reading Plan</h2>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#3F6B55]">Total pages</span>
              <input
                type="number"
                min={1}
                value={totalPages}
                onChange={(e) => setTotalPages(Number(e.target.value))}
                className="w-full rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-sm text-[#0F3D2A]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#3F6B55]">Current page</span>
              <input
                type="number"
                min={0}
                value={currentPage}
                onChange={(e) => setCurrentPage(Number(e.target.value))}
                className="w-full rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-sm text-[#0F3D2A]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#3F6B55]">Finish in (days)</span>
              <input
                type="number"
                min={1}
                value={targetDays}
                onChange={(e) => setTargetDays(Number(e.target.value))}
                className="w-full rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-sm text-[#0F3D2A]"
              />
            </label>
          </div>

          <div
            className="rounded-[14px] p-4 text-[#FFFFFF]"
            style={{ background: "linear-gradient(135deg, #0B4A2E, #14804A)" }}
          >
            <p className="text-xs text-[#CFEBDA]">Your daily target</p>
            <p className="mt-1 font-serif text-2xl font-bold">
              {dailyTarget} pages / day
            </p>
            <p className="mt-0.5 text-xs text-[#B4EFD0]">
              {remainingPages} pages left over {targetDays} days
            </p>
          </div>
        </section>

        {/* Chapter Summaries ("What I learned") */}
        <section className="rounded-[20px] border border-[#D3E8DA] bg-[#FFFFFF] p-6 space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#0F3D2A]">
            Chapter Summary · What I learned
          </h2>
          <input
            type="text"
            value={chapterTitle}
            onChange={(e) => setChapterTitle(e.target.value)}
            className="w-full rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-sm text-[#0F3D2A]"
          />
          <textarea
            rows={3}
            value={learnedText}
            onChange={(e) => setLearnedText(e.target.value)}
            placeholder="In your own words, what did you learn from this chapter?"
            className="w-full rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-sm text-[#0F3D2A]"
          />
          <button
            type="button"
            onClick={handleSaveSummary}
            className="inline-flex min-h-[40px] items-center rounded-[10px] bg-[#14804A] px-4 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]"
          >
            Save Summary
          </button>
          {summaries.length > 0 && (
            <ul className="space-y-2 pt-2">
              {summaries.map((s, i) => (
                <li key={i} className="rounded-[10px] bg-[#F3FAF5] p-3 text-xs">
                  <p className="font-semibold text-[#0F3D2A]">{s.chapter}</p>
                  <p className="mt-1 text-[#3F6B55]">{s.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Exam Mode */}
        <section className="rounded-[20px] border border-[#D3E8DA] bg-[#F3FAF5] p-6 space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#0F3D2A]">Exam Mode</h2>
          <p className="text-xs text-[#3F6B55]">
            Revise only the ink tags you pick before your target exam date.
          </p>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[#3F6B55]">Exam Date</span>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full rounded-[10px] border border-[#D3E8DA] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F3D2A]"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {["Idea", "Quote", "Doubt", "To-do"].map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${
                    active
                      ? "border-[#14804A] bg-[#14804A] text-[#FFFFFF]"
                      : "border-[#D3E8DA] bg-[#FFFFFF] text-[#3F6B55]"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <Link
            href="/notes"
            className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[#14804A] px-5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]"
          >
            Start Exam Revision ({selectedTags.length} tags)
          </Link>
        </section>
      </main>
    </div>
  );
}
