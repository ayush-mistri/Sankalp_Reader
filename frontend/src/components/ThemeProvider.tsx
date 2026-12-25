"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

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
const CHANGE_EVENT = "sankalp-theme-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function getSnapshot(): StudyTheme {
  if (typeof window === "undefined") return "paper";
  const saved = window.localStorage.getItem(STORAGE_KEY) as StudyTheme | null;
  if (saved === "paper" || saved === "sepia" || saved === "night") {
    return saved;
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "night" : "paper";
}

function getServerSnapshot(): StudyTheme {
  return "paper";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  function setTheme(next: StudyTheme) {
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.setAttribute("data-theme", next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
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

export function useTheme() {
  return useContext(ThemeContext);
}
