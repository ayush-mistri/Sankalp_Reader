"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

export type UiMode = "dark" | "light";

const STORAGE_KEY = "sankalp-ui-mode";
const CHANGE_EVENT = "sankalp-ui-mode-change";

export function subscribeUiMode(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export function getUiModeSnapshot(): UiMode {
  if (typeof window === "undefined") return "dark";
  const attr = document.documentElement.getAttribute("data-ui-mode");
  if (attr === "light" || attr === "dark") return attr;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  return saved === "light" ? "light" : "dark";
}

function getServerSnapshot(): UiMode {
  return "dark";
}

export function setUiMode(mode: UiMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, mode);
  document.documentElement.setAttribute("data-ui-mode", mode);
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute("content", mode === "light" ? "#fffdf9" : "#17221c");
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useUiMode() {
  const mode = useSyncExternalStore(subscribeUiMode, getUiModeSnapshot, getServerSnapshot);

  function toggleMode() {
    setUiMode(mode === "dark" ? "light" : "dark");
  }

  return { mode, toggleMode, setMode: setUiMode };
}

export function UiModeToggle() {
  const { mode, toggleMode } = useUiMode();
  const isLight = mode === "light";

  return (
    <button
      type="button"
      onClick={toggleMode}
      aria-label={isLight ? "Switch to dark theme" : "Switch to light theme"}
      title={isLight ? "Switch to dark theme" : "Switch to light theme"}
      className="inline-flex h-10 w-10 sm:w-auto items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0 sm:px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
    >
      {isLight ? (
        <>
          <Moon className="h-4 w-4 text-[var(--eyebrow)]" strokeWidth={1.75} />
          <span className="hidden sm:inline">Dark</span>
        </>
      ) : (
        <>
          <Sun className="h-4 w-4 text-[var(--eyebrow)]" strokeWidth={1.75} />
          <span className="hidden sm:inline">Light</span>
        </>
      )}
    </button>
  );
}
