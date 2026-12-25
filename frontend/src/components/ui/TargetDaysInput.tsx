"use client";

import { useState, type FormEvent } from "react";

interface TargetDaysInputProps {
  onSelectDays: (isoDate: string) => void;
  compact?: boolean;
}

export function addDaysToLocalIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TargetDaysInput({
  onSelectDays,
  compact = false,
}: TargetDaysInputProps) {
  const [daysText, setDaysText] = useState("");

  function handleApply(e: FormEvent) {
    e.preventDefault();
    const parsed = Number.parseInt(daysText.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.min(365, parsed);
    onSelectDays(addDaysToLocalIso(clamped));
    setDaysText("");
  }

  return (
    <form onSubmit={handleApply} className="inline-flex items-center gap-1">
      <input
        type="number"
        min={1}
        max={365}
        inputMode="numeric"
        value={daysText}
        onChange={(e) => setDaysText(e.target.value)}
        placeholder="Days"
        aria-label="Custom target days"
        className={
          compact
            ? "w-14 rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            : "w-16 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[11px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
        }
      />
      <button
        type="submit"
        className={
          compact
            ? "rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
            : "rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
        }
      >
        Set
      </button>
    </form>
  );
}
