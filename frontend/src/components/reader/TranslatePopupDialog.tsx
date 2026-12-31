"use client";

import Link from "next/link";
import { Loader2, Pause, Play, RotateCcw, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { pickDefaultVoiceForLanguage } from "./readerUtils";

interface TranslateDefinition {
  partOfSpeech: string;
  terms: string[];
}

interface TranslatePopupDialogProps {
  sourceText: string;
  initialTargetLang: string;
  lockedPro: boolean;
  onChangeTargetLang: (lang: string) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

const LANG_OPTIONS = [
  { code: "gu", label: "Gujarati" },
  { code: "hi", label: "Hindi" },
  { code: "en", label: "English" },
  { code: "mr", label: "Marathi" },
];

function splitTtsChunks(text: string, maxLen = 180): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const parts = clean.split(/(?<=[.!?।॥\n])\s+/);
  const out: string[] = [];
  let buf = "";
  for (const part of parts) {
    if ((buf + " " + part).trim().length <= maxLen) {
      buf = (buf ? buf + " " : "") + part;
    } else {
      if (buf) out.push(buf);
      if (part.length <= maxLen) {
        buf = part;
      } else {
        const words = part.split(" ");
        let wBuf = "";
        for (const w of words) {
          if ((wBuf + " " + w).trim().length <= maxLen) {
            wBuf = (wBuf ? wBuf + " " : "") + w;
          } else {
            if (wBuf) out.push(wBuf);
            wBuf = w.slice(0, maxLen);
          }
        }
        buf = wBuf;
      }
    }
  }
  if (buf) out.push(buf);
  return out;
}

export function TranslatePopupDialog({
  sourceText,
  initialTargetLang,
  lockedPro,
  onChangeTargetLang,
  onToast,
  onClose,
}: TranslatePopupDialogProps) {
  const [targetLang, setTargetLang] = useState(initialTargetLang);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [definitions, setDefinitions] = useState<TranslateDefinition[]>([]);
  const [loading, setLoading] = useState(!lockedPro);
  const [error, setError] = useState<string | null>(null);

  const [speechState, setSpeechState] = useState<"idle" | "playing" | "paused">("idle");
  const [highlightRange, setHighlightRange] = useState<{ start: number; end: number } | null>(
    null
  );
  const speechGenRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wordTimerRef = useRef<number | null>(null);
  const speechPausedRef = useRef(false);

  const stopSpeech = useCallback(() => {
    speechGenRef.current += 1;
    speechPausedRef.current = false;
    if (wordTimerRef.current !== null) {
      window.clearInterval(wordTimerRef.current);
      wordTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState("idle");
    setHighlightRange(null);
  }, []);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [stopSpeech]);

  useEffect(() => {
    if (lockedPro) return;
    let active = true;

    fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: sourceText, target: targetLang }),
    })
      .then(async (res) => {
        const data = (await res.json()) as {
          translatedText?: string;
          definitions?: TranslateDefinition[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.translatedText) {
          setError(data.error ?? "Could not translate right now.");
          setLoading(false);
          return;
        }
        setTranslatedText(data.translatedText);
        setDefinitions(Array.isArray(data.definitions) ? data.definitions : []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Offline or network unavailable for translation.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [lockedPro, sourceText, targetLang]);

  function handleSelectLanguage(lang: string) {
    if (lang === targetLang) return;
    stopSpeech();
    setTargetLang(lang);
    onChangeTargetLang(lang);
    setLoading(true);
    setError(null);
    setTranslatedText(null);
    setDefinitions([]);
  }

  function startAudioFallback(text: string, lang: string, gen: number) {
    const chunks = splitTtsChunks(text, 180);
    if (chunks.length === 0) {
      setSpeechState("idle");
      return;
    }

    let searchOffset = 0;
    const playChunk = (index: number) => {
      if (speechGenRef.current !== gen) return;
      if (index >= chunks.length) {
        audioRef.current = null;
        setSpeechState("idle");
        setHighlightRange(null);
        return;
      }

      const chunk = chunks[index];
      const pos = text.indexOf(chunk, searchOffset);
      const basePos = pos !== -1 ? pos : 0;
      if (pos !== -1) searchOffset = pos + chunk.length;

      const wordMatches = Array.from(chunk.matchAll(/\S+/g));
      const totalChars = Math.max(
        1,
        wordMatches.reduce((sum, m) => sum + m[0].length, 0)
      );
      let acc = 0;
      const wordTimings = wordMatches.map((m) => {
        const len = m[0].length;
        const startRatio = acc / totalChars;
        acc += len;
        return {
          start: basePos + (m.index ?? 0),
          end: basePos + (m.index ?? 0) + len,
          startRatio,
          endRatio: acc / totalChars,
        };
      });

      if (wordTimings.length > 0) {
        setHighlightRange({ start: wordTimings[0].start, end: wordTimings[0].end });
      }

      const audio = new Audio(
        `/api/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(chunk)}`
      );
      audioRef.current = audio;
      audio.ontimeupdate = () => {
        if (speechGenRef.current !== gen || wordTimings.length === 0) return;
        const duration = audio.duration;
        if (!duration || !Number.isFinite(duration)) return;
        const progress = Math.min(0.999, Math.max(0, audio.currentTime / duration));
        const active =
          wordTimings.find((w) => progress >= w.startRatio && progress < w.endRatio) ??
          wordTimings[wordTimings.length - 1];
        setHighlightRange((prev) =>
          prev && prev.start === active.start && prev.end === active.end
            ? prev
            : { start: active.start, end: active.end }
        );
      };
      audio.onended = () => {
        if (speechGenRef.current !== gen) return;
        playChunk(index + 1);
      };
      audio.onerror = () => {
        if (speechGenRef.current !== gen) return;
        audioRef.current = null;
        setSpeechState("idle");
        setHighlightRange(null);
        onToast("Could not play voice for this language right now.");
      };
      audio.play().catch(() => {
        if (speechGenRef.current !== gen) return;
        audioRef.current = null;
        setSpeechState("idle");
        setHighlightRange(null);
      });
    };

    playChunk(0);
  }

  function startSpeech(text: string, lang: string) {
    if (typeof window === "undefined" || !text.trim()) return;
    const gen = ++speechGenRef.current;
    speechPausedRef.current = false;
    if (wordTimerRef.current !== null) {
      window.clearInterval(wordTimerRef.current);
      wordTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState("playing");
    setHighlightRange(null);

    const primary = lang.toLowerCase().split("-")[0];
    const voices = "speechSynthesis" in window ? window.speechSynthesis.getVoices() : [];
    const matchedVoice = pickDefaultVoiceForLanguage(voices, primary);

    if (!matchedVoice || !("speechSynthesis" in window)) {
      startAudioFallback(text, primary, gen);
      return;
    }

    window.setTimeout(() => {
      if (speechGenRef.current !== gen) return;
      const utter = new SpeechSynthesisUtterance(text);
      utter.voice = matchedVoice;
      utter.lang = matchedVoice.lang;

      let boundaryFired = false;
      const wordMatches = Array.from(text.matchAll(/\S+/g));
      const totalChars = Math.max(
        1,
        wordMatches.reduce((sum, m) => sum + m[0].length, 0)
      );
      let acc = 0;
      const estDurationMs = Math.max(700, (totalChars / 13.5) * 1000);
      const wordTimings = wordMatches.map((m) => {
        const len = m[0].length;
        const startRatio = acc / totalChars;
        acc += len;
        return {
          start: m.index ?? 0,
          end: (m.index ?? 0) + len,
          startRatio,
          endRatio: acc / totalChars,
        };
      });
      let elapsedMs = 0;
      let lastTick = Date.now();

      utter.onstart = () => {
        if (speechGenRef.current !== gen || wordTimings.length === 0) return;
        lastTick = Date.now();
        wordTimerRef.current = window.setInterval(() => {
          if (speechGenRef.current !== gen || boundaryFired) {
            if (wordTimerRef.current !== null) {
              window.clearInterval(wordTimerRef.current);
              wordTimerRef.current = null;
            }
            return;
          }
          const now = Date.now();
          if (!speechPausedRef.current) {
            elapsedMs += now - lastTick;
          }
          lastTick = now;
          const progress = Math.min(0.999, Math.max(0, elapsedMs / estDurationMs));
          const active =
            wordTimings.find((w) => progress >= w.startRatio && progress < w.endRatio) ??
            wordTimings[wordTimings.length - 1];
          setHighlightRange((prev) =>
            prev && prev.start === active.start && prev.end === active.end
              ? prev
              : { start: active.start, end: active.end }
          );
        }, 140);
      };

      utter.onboundary = (e) => {
        if (speechGenRef.current !== gen) return;
        boundaryFired = true;
        if (wordTimerRef.current !== null) {
          window.clearInterval(wordTimerRef.current);
          wordTimerRef.current = null;
        }
        const start = Math.max(0, e.charIndex);
        let end = e.charLength && e.charLength > 0 ? start + e.charLength : start;
        if (end <= start) {
          const match = text.slice(start).match(/^\S+/);
          end = start + (match ? match[0].length : 1);
        }
        setHighlightRange({ start, end: Math.min(text.length, end) });
      };
      utter.onend = () => {
        if (speechGenRef.current !== gen) return;
        if (wordTimerRef.current !== null) {
          window.clearInterval(wordTimerRef.current);
          wordTimerRef.current = null;
        }
        setSpeechState("idle");
        setHighlightRange(null);
      };
      utter.onerror = () => {
        if (speechGenRef.current !== gen) return;
        if (wordTimerRef.current !== null) {
          window.clearInterval(wordTimerRef.current);
          wordTimerRef.current = null;
        }
        startAudioFallback(text, primary, gen);
      };
      window.speechSynthesis.speak(utter);
    }, 40);
  }

  function togglePlayPause() {
    if (typeof window === "undefined") return;
    if (audioRef.current) {
      if (speechState === "playing") {
        audioRef.current.pause();
        setSpeechState("paused");
      } else if (speechState === "paused") {
        void audioRef.current.play();
        setSpeechState("playing");
      }
      return;
    }
    if (!("speechSynthesis" in window)) return;
    if (speechState === "playing") {
      speechPausedRef.current = true;
      window.speechSynthesis.pause();
      setSpeechState("paused");
    } else if (speechState === "paused") {
      speechPausedRef.current = false;
      window.speechSynthesis.resume();
      setSpeechState("playing");
    } else if (translatedText) {
      startSpeech(translatedText, targetLang);
    }
  }

  function handleClose() {
    stopSpeech();
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Word and phrase translation"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-3 sm:p-4 backdrop-blur-[1px]"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="dialog-enter shadow-classic-hero flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      >
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[var(--border)] pb-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
              Translate &amp; Meaning
            </p>
            <p className="mt-0.5 line-clamp-2 font-serif text-sm font-semibold text-[var(--text)]">
              &ldquo;{sourceText}&rdquo;
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close translation popup"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {lockedPro ? (
          <div className="mt-3.5 space-y-3">
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Instant word &amp; phrase translation (Gujarati, Hindi, English, and more) is a{" "}
              <strong className="text-[var(--text)]">Pro</strong> feature. Upgrade your plan to unlock unlimited translations inside every book.
            </p>
            <Link
              href="/dashboard?section=billing"
              onClick={handleClose}
              className="inline-flex min-h-[40px] w-full items-center justify-center rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              Upgrade to Pro
            </Link>
          </div>
        ) : (
          <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {LANG_OPTIONS.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelectLanguage(lang.code)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      targetLang === lang.code
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>

              {translatedText && !loading && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={
                      speechState === "playing"
                        ? "Pause translation audio"
                        : speechState === "paused"
                          ? "Resume translation audio"
                          : "Play translation audio"
                    }
                    title={
                      speechState === "playing"
                        ? "Pause"
                        : speechState === "paused"
                          ? "Resume"
                          : "Speak"
                    }
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                      speechState === "playing"
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                    }`}
                  >
                    {speechState === "playing" ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : speechState === "paused" ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {speechState !== "idle" && (
                    <button
                      type="button"
                      onClick={() => startSpeech(translatedText, targetLang)}
                      aria-label="Restart translation audio"
                      title="Restart"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {loading ? (
              <div className="flex items-center gap-2 py-4 text-xs text-[var(--muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                <span>Translating...</span>
              </div>
            ) : error ? (
              <p className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger-text)]">
                {error}
              </p>
            ) : (
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <p className="whitespace-pre-wrap font-serif text-sm sm:text-base font-semibold leading-relaxed text-[var(--text)]">
                  {translatedText && highlightRange ? (
                    <>
                      {translatedText.slice(0, highlightRange.start)}
                      <mark className="rounded-[3px] bg-[var(--accent)]/40 px-0.5 text-[var(--text)]">
                        {translatedText.slice(highlightRange.start, highlightRange.end)}
                      </mark>
                      {translatedText.slice(highlightRange.end)}
                    </>
                  ) : (
                    translatedText
                  )}
                </p>

                {definitions.length > 0 && (
                  <div className="space-y-1 border-t border-[var(--border)]/70 pt-2 text-xs">
                    {definitions.slice(0, 3).map((def, idx) => (
                      <p key={`${def.partOfSpeech}-${idx}`} className="text-[var(--muted)]">
                        {def.partOfSpeech && (
                          <span className="mr-1.5 font-semibold italic text-[var(--eyebrow)]">
                            {def.partOfSpeech}:
                          </span>
                        )}
                        <span className="text-[var(--text)]">{def.terms.join(", ")}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
