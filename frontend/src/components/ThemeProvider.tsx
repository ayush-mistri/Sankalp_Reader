"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type StudyTheme = "paper" | "sepia" | "night";

interface ThemeContextValue {
  theme: StudyTheme;
  setTheme: (theme: StudyTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "paper",
  setTheme: () => {},
});

const STORAGE_KEY = "sankalp-theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<StudyTheme>("paper");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) as StudyTheme | null;
    if (saved === "paper" || saved === "sepia" || saved === "night") {
      setThemeState(saved);
      document.documentElement.setAttribute("data-theme", saved);
      return;
    }

    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const initial: StudyTheme = prefersDark ? "night" : "paper";
    setThemeState(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  function setTheme(next: StudyTheme) {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.setAttribute("data-theme", next);
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useStudyTheme() {
  return useContext(ThemeContext);
}
