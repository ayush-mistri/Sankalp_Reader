"use client";

import { BookOpen, Moon, Sun } from "lucide-react";
import { type StudyTheme, useStudyTheme } from "./ThemeProvider";

const THEMES: { id: StudyTheme; label: string; swatch: string; icon: typeof Sun }[] = [
  { id: "paper", label: "Paper", swatch: "#FAF6EE", icon: Sun },
  { id: "sepia", label: "Sepia", swatch: "#F1E7D0", icon: BookOpen },
  { id: "night", label: "Night", swatch: "#16140F", icon: Moon },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useStudyTheme();

  return (
    <div
      role="group"
      aria-label="Reading theme"
      className="inline-flex items-center rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-1"
    >
      {THEMES.map((t) => {
        const active = theme === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setTheme(t.id)}
            aria-pressed={active}
            title={`${t.label} theme`}
            className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors duration-150 ${
              active
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            <span
              className="h-3 w-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: t.swatch }}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
