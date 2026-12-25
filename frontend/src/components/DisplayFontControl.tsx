"use client";

import { Check, ChevronDown, RotateCcw } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

export type UiFontStyle =
  | "classic"
  | "inter"
  | "jakarta"
  | "dm-sans"
  | "outfit"
  | "poppins"
  | "newsreader"
  | "lora"
  | "merriweather"
  | "playfair"
  | "atkinson"
  | "mono";

export interface UiTypographyPrefs {
  font: UiFontStyle;
}

const STORAGE_KEY = "sankalp-ui-typography-v1";
const CHANGE_EVENT = "sankalp-ui-typography-change";
const DEFAULT_PREFS: UiTypographyPrefs = { font: "classic" };

const FONT_OPTIONS: { id: UiFontStyle; label: string }[] = [
  { id: "classic", label: "Classic (Inter + Newsreader)" },
  { id: "inter", label: "Inter — Clean Sans" },
  { id: "jakarta", label: "Plus Jakarta Sans" },
  { id: "dm-sans", label: "DM Sans" },
  { id: "outfit", label: "Outfit" },
  { id: "poppins", label: "Poppins" },
  { id: "newsreader", label: "Newsreader — Book Serif" },
  { id: "lora", label: "Lora — Literary Serif" },
  { id: "merriweather", label: "Merriweather — Classic Serif" },
  { id: "playfair", label: "Playfair Display — Editorial" },
  { id: "atkinson", label: "Atkinson Hyperlegible" },
  { id: "mono", label: "JetBrains Mono" },
];

const VALID_FONTS = new Set<string>(FONT_OPTIONS.map((o) => o.id));

let cachedRaw: string | null = null;
let cachedSnapshot: UiTypographyPrefs = DEFAULT_PREFS;

function parsePrefs(raw: string | null): UiTypographyPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed = JSON.parse(raw) as Partial<UiTypographyPrefs>;
    const font: UiFontStyle =
      typeof parsed.font === "string" && VALID_FONTS.has(parsed.font)
        ? (parsed.font as UiFontStyle)
        : "classic";
    return { font };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function subscribeUiTypography(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export function getUiTypographySnapshot(): UiTypographyPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSnapshot = parsePrefs(raw);
  }
  return cachedSnapshot;
}

function getServerSnapshot(): UiTypographyPrefs {
  return DEFAULT_PREFS;
}

function applyTypographyToDocument(prefs: UiTypographyPrefs) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.removeAttribute("data-ui-scale");
  root.style.fontSize = "";
  if (prefs.font === "classic") {
    root.removeAttribute("data-ui-font");
  } else {
    root.setAttribute("data-ui-font", prefs.font);
  }
}

export function setUiTypography(next: Partial<UiTypographyPrefs>) {
  if (typeof window === "undefined") return;
  const current = getUiTypographySnapshot();
  const merged: UiTypographyPrefs = {
    font: next.font ?? current.font,
  };
  const serialized = JSON.stringify(merged);
  cachedRaw = serialized;
  cachedSnapshot = merged;
  window.localStorage.setItem(STORAGE_KEY, serialized);
  applyTypographyToDocument(merged);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function DisplayFontSettingsCard() {
  const prefs = useSyncExternalStore(
    subscribeUiTypography,
    getUiTypographySnapshot,
    getServerSnapshot
  );
  const [fontMenuOpen, setFontMenuOpen] = useState(false);

  useEffect(() => {
    applyTypographyToDocument(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!fontMenuOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFontMenuOpen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [fontMenuOpen]);

  const isCustomized = prefs.font !== "classic";
  const activeFontLabel =
    FONT_OPTIONS.find((opt) => opt.id === prefs.font)?.label ?? FONT_OPTIONS[0].label;

  return (
    <section className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h2 className="font-serif text-lg font-bold text-[var(--text)] sm:text-xl">
            Website Font Style
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
            Choose a typeface for menus, headings, and cards across the entire website.
          </p>
        </div>

        {isCustomized && (
          <button
            type="button"
            onClick={() => {
              setUiTypography(DEFAULT_PREFS);
              setFontMenuOpen(false);
            }}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Reset to Default</span>
          </button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-start">
        <div className="relative">
          <span
            id="settings-font-style-label"
            className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]"
          >
            Font Style
          </span>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={fontMenuOpen}
            aria-labelledby="settings-font-style-label"
            onClick={() => setFontMenuOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] focus:border-[var(--accent)] focus:outline-none"
          >
            <span className="truncate">{activeFontLabel}</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${
                fontMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {fontMenuOpen && (
            <ul
              role="listbox"
              aria-labelledby="settings-font-style-label"
              className="mt-1.5 max-h-56 w-full overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-1 shadow-[var(--shadow-lift)]"
            >
              {FONT_OPTIONS.map((opt) => {
                const active = prefs.font === opt.id;
                return (
                  <li key={opt.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        setUiTypography({ font: opt.id });
                        setFontMenuOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                          : "font-medium text-[var(--text)] hover:bg-[var(--surface)]"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
            Live Preview
          </p>
          <p className="mt-1.5 font-serif text-base font-semibold text-[var(--text)]">
            Calm, focused reading every day.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
            Your selected typeface applies immediately across the home page, dashboard, library, and dialogs.
          </p>
        </div>
      </div>
    </section>
  );
}
