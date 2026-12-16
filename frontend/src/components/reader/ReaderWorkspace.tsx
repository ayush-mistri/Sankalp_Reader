"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CornerUpLeft,
  FileText,
  Highlighter,
  Layers,
  List,
  Lock,
  MessageSquarePlus,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  SkipBack,
  SkipForward,
  Square,
  StickyNote,
  Tag,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PdfCanvasViewer } from "@/components/reader/PdfCanvasViewer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, refreshSession } from "@/lib/api";
import type { ParsedChapter } from "@/lib/epubParser";
import {
  type BookRibbon,
  type StickyBand,
  type StickyBandColor,
  clearBookRibbon,
  extractPdfParagraphs,
  getBookHighlights,
  getBookRibbon,
  getBookStickyBands,
  loadLocalBookContent,
  recordReadingActivity,
  runPdfOcrPages,
  saveBookHighlights,
  saveBookRibbon,
  saveBookStickyBands,
  updateBookReadingProgress,
} from "@/lib/localBookStore";
import {
  dismissStudyHint,
  setWorkspaceMode,
  STUDY_MODE_COMING_SOON,
  useWorkspacePrefs,
} from "@/lib/workspaceModeStore";

export type InkType = "idea" | "quote" | "doubt" | "todo";

export interface ReaderHighlight {
  id: string;
  paragraphIndex: number;
  text: string;
  ink: InkType;
  colorHex?: string;
  note?: string;
  isFlashcard?: boolean;
}

export interface BookSlide {
  index: number;
  items: { index: number; text: string }[];
}

export interface SlideLayoutBudget {
  targetLines: number;
  charsPerLine: number;
}

interface SearchOccurrence {
  slideIndex: number;
  itemIdx: number;
  paragraphIndex: number;
  charOffset: number;
}

function collectSearchOccurrences(
  query: string,
  isSlides: boolean,
  slides: BookSlide[],
  paragraphs: string[]
): SearchOccurrence[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchOccurrence[] = [];

  const pushMatches = (text: string, slideIndex: number, itemIdx: number, paragraphIndex: number) => {
    const lower = text.toLowerCase();
    let pos = 0;
    while (pos < lower.length) {
      const hit = lower.indexOf(q, pos);
      if (hit === -1) break;
      results.push({ slideIndex, itemIdx, paragraphIndex, charOffset: hit });
      pos = hit + q.length;
    }
  };

  if (isSlides) {
    for (const s of slides) {
      for (let itemIdx = 0; itemIdx < s.items.length; itemIdx++) {
        pushMatches(s.items[itemIdx].text, s.index, itemIdx, s.items[itemIdx].index);
      }
    }
  } else {
    for (let idx = 0; idx < paragraphs.length; idx++) {
      pushMatches(paragraphs[idx], 0, idx, idx);
    }
  }

  return results;
}

const DEFAULT_SLIDE_BUDGET: SlideLayoutBudget = {
  targetLines: 26,
  charsPerLine: 94,
};

const PARA_GAP_LINES = 0.52;

function estimateVisualLines(text: string, charsPerLine: number): number {
  const effectiveChars = Math.max(32, charsPerLine);
  return Math.max(1, Math.ceil(text.length / effectiveChars));
}

function splitIntoSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const words = trimmed.split(/\s+/);
  const sentences: string[] = [];
  let current: string[] = [];
  const abbr = /^(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|No|Vol|Fig|Ch|pp|vs|etc|e\.g|i\.e|[A-Z])\.$/i;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    current.push(word);
    const bareWord = word.replace(/["”’')\]]+$/, "");
    const endsSentence = /[.!?]["”’')\]]*$/.test(word) && !abbr.test(bareWord);
    if (endsSentence && current.join(" ").length >= 24) {
      sentences.push(current.join(" "));
      current = [];
    }
  }
  if (current.length > 0) {
    const tail = current.join(" ");
    if (sentences.length > 0 && tail.length < 20) {
      sentences[sentences.length - 1] += " " + tail;
    } else {
      sentences.push(tail);
    }
  }
  return sentences;
}

function measureSlideLines(items: { text: string }[], charsPerLine: number): number {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    if (i > 0) total += PARA_GAP_LINES;
    total += estimateVisualLines(items[i].text, charsPerLine);
  }
  return total;
}

function paginateParagraphs(
  paragraphs: string[],
  budget: SlideLayoutBudget = DEFAULT_SLIDE_BUDGET,
  chapterStartIndices: number[] = []
): BookSlide[] {
  if (paragraphs.length === 0) {
    return [{ index: 0, items: [] }];
  }

  // Keep short sample books / short notes split across slides so navigation stays interactive
  const totalChars = paragraphs.reduce((sum, p) => sum + p.length, 0);
  if (paragraphs.length <= 4 && totalChars <= 1600) {
    return paragraphs.map((text, idx) => ({
      index: idx,
      items: [{ index: idx, text }],
    }));
  }

  const chapterStarts = new Set(
    chapterStartIndices.filter((n) => Number.isFinite(n) && n > 0 && n < paragraphs.length)
  );
  const { targetLines, charsPerLine } = budget;
  const slides: BookSlide[] = [];
  let buffer: { index: number; text: string }[] = [];
  let usedLines = 0;

  const flush = () => {
    if (buffer.length > 0) {
      slides.push({ index: slides.length, items: buffer });
      buffer = [];
      usedLines = 0;
    }
  };

  for (let i = 0; i < paragraphs.length; i++) {
    // Open each detected chapter on a fresh page/slide
    if (chapterStarts.has(i) && buffer.length > 0) {
      flush();
    }

    const text = paragraphs[i];
    const paraLines = estimateVisualLines(text, charsPerLine);
    const gap = buffer.length > 0 ? PARA_GAP_LINES : 0;

    // Whole paragraph fits comfortably on the current slide
    if (usedLines + gap + paraLines <= targetLines) {
      buffer.push({ index: i, text });
      usedLines += gap + paraLines;
      continue;
    }

    // Current slide is nearly full (>= 94%) and next paragraph fits on its own slide
    if (buffer.length > 0 && usedLines >= targetLines * 0.94 && paraLines <= targetLines) {
      flush();
      buffer.push({ index: i, text });
      usedLines = paraLines;
      continue;
    }

    // Either current slide still has space to fill or paragraph exceeds one screen:
    // split cleanly at sentence boundaries so text extends comfortably down to the nav bar.
    const sentences = splitIntoSentences(text);
    if (sentences.length <= 1) {
      if (buffer.length > 0) flush();
      buffer.push({ index: i, text });
      usedLines = paraLines;
      if (usedLines >= targetLines) flush();
      continue;
    }

    let chunk: string[] = [];
    let chunkGap = buffer.length > 0 ? PARA_GAP_LINES : 0;

    const commitChunk = () => {
      if (chunk.length === 0) return;
      const chunkText = chunk.join(" ");
      buffer.push({ index: i, text: chunkText });
      usedLines += chunkGap + estimateVisualLines(chunkText, charsPerLine);
      chunk = [];
      chunkGap = 0;
    };

    for (let s = 0; s < sentences.length; s++) {
      const sentence = sentences[s];
      const candidateText = chunk.length > 0 ? `${chunk.join(" ")} ${sentence}` : sentence;
      const candidateLines = estimateVisualLines(candidateText, charsPerLine);

      if (
        usedLines + chunkGap + candidateLines <= targetLines ||
        (buffer.length === 0 && chunk.length === 0)
      ) {
        chunk.push(sentence);
      } else {
        commitChunk();
        flush();
        chunkGap = 0;
        chunk.push(sentence);
      }
    }
    commitChunk();
    if (usedLines >= targetLines) {
      flush();
    }
  }
  flush();

  // Merge a tiny trailing slide onto the previous slide when room permits (never across chapters)
  if (slides.length >= 2) {
    const last = slides[slides.length - 1];
    const prev = slides[slides.length - 2];
    const lastPrev = prev.items[prev.items.length - 1];
    const firstLast = last.items[0];
    const startsNewChapter =
      Boolean(firstLast) &&
      chapterStarts.has(firstLast.index) &&
      lastPrev?.index !== firstLast.index;
    const lastLines = measureSlideLines(last.items, charsPerLine);
    const prevLines = measureSlideLines(prev.items, charsPerLine);
    if (!startsNewChapter && lastLines <= 3 && prevLines + PARA_GAP_LINES + lastLines <= targetLines + 2) {
      if (lastPrev && firstLast && lastPrev.index === firstLast.index) {
        lastPrev.text = `${lastPrev.text} ${firstLast.text}`;
        prev.items.push(...last.items.slice(1));
      } else {
        prev.items.push(...last.items);
      }
      slides.pop();
    }
  }

  return slides;
}

function findSlideIndexForParagraph(targetParaIdx: number, slideList: BookSlide[]): number {
  if (slideList.length === 0) return 0;
  const exact = slideList.findIndex((s) => s.items.some((it) => it.index === targetParaIdx));
  if (exact !== -1) return exact;
  const after = slideList.findIndex((s) => s.items.some((it) => it.index >= targetParaIdx));
  return after !== -1 ? after : Math.max(0, slideList.length - 1);
}

function getTopVisibleParagraphIndex(articleEl: HTMLElement | null): number {
  if (!articleEl) return 0;
  const articleTop = articleEl.getBoundingClientRect().top + 20;
  const paras = articleEl.querySelectorAll<HTMLElement>('[id^="para-"]');
  for (let i = 0; i < paras.length; i++) {
    const el = paras[i];
    if (el.getBoundingClientRect().bottom >= articleTop) {
      const parsed = Number.parseInt(el.id.replace("para-", ""), 10);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
  }
  return 0;
}

const STICKY_BAND_THEMES: Record<
  StickyBandColor,
  { label: string; tabBg: string; spineBg: string; textColor: string; border: string }
> = {
  yellow: {
    label: "Yellow",
    tabBg: "#FDE68A",
    spineBg: "#D97706",
    textColor: "#451A03",
    border: "#F59E0B",
  },
  emerald: {
    label: "Mint",
    tabBg: "#A7F3D0",
    spineBg: "#059669",
    textColor: "#064E3B",
    border: "#10B981",
  },
  coral: {
    label: "Coral",
    tabBg: "#FECDD3",
    spineBg: "#E11D48",
    textColor: "#4C0519",
    border: "#F43F5E",
  },
  sky: {
    label: "Sky",
    tabBg: "#BAE6FD",
    spineBg: "#0284C7",
    textColor: "#0C4A6E",
    border: "#0EA5E9",
  },
};

const STICKY_BAND_COLOR_ORDER: StickyBandColor[] = ["yellow", "emerald", "coral", "sky"];

interface ReaderWorkspaceProps {
  bookId: string;
  title: string;
  author: string;
  paragraphs: string[];
  initialHighlights: ReaderHighlight[];
  onBack?: () => void;
  embedded?: boolean;
}

const INK_OPTIONS: { type: InkType; label: string; color: string }[] = [
  { type: "idea", label: "Idea", color: "#F2C14E" },
  { type: "quote", label: "Quote", color: "#7DB7E8" },
  { type: "doubt", label: "Doubt", color: "#E88A8A" },
  { type: "todo", label: "To-do", color: "#8CC59A" },
];

const PALETTE_COLORS: { hex: string; label: string; ink: InkType }[] = [
  // Row 1: WordPad vivid highlight markers
  { hex: "#FDE047", label: "Yellow", ink: "idea" },
  { hex: "#4ADE80", label: "Bright Green", ink: "todo" },
  { hex: "#22D3EE", label: "Turquoise", ink: "quote" },
  { hex: "#F472B6", label: "Pink", ink: "doubt" },
  { hex: "#60A5FA", label: "Sky Blue", ink: "quote" },
  { hex: "#FB923C", label: "Orange", ink: "idea" },
  // Row 2: Classic study desk pastel inks
  { hex: "#F2C14E", label: "Amber Gold", ink: "idea" },
  { hex: "#8CC59A", label: "Sage Green", ink: "todo" },
  { hex: "#7DB7E8", label: "Soft Azure", ink: "quote" },
  { hex: "#E88A8A", label: "Coral Rose", ink: "doubt" },
  { hex: "#C084FC", label: "Lavender", ink: "idea" },
  { hex: "#FDBA74", label: "Warm Peach", ink: "doubt" },
  // Row 3: Deep Paint shades
  { hex: "#EF4444", label: "Red", ink: "doubt" },
  { hex: "#10B981", label: "Emerald", ink: "todo" },
  { hex: "#2563EB", label: "Cobalt Blue", ink: "quote" },
  { hex: "#9333EA", label: "Purple", ink: "quote" },
  { hex: "#D97706", label: "Bronze", ink: "idea" },
  { hex: "#94A3B8", label: "Cool Slate", ink: "doubt" },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(242, 193, 78, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface SpeechChunk {
  paragraphIndex: number;
  text: string;
}

const SPEECH_RATE_STORAGE_KEY = "sankalp-reader-tts-rate-v1";
const SPEECH_VOICE_STORAGE_KEY = "sankalp-reader-tts-voice-v1";
const SPEECH_AUTOTURN_STORAGE_KEY = "sankalp-reader-tts-autoturn-v1";
const SPEECH_SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 2] as const;

function splitTextIntoSentences(raw: string): string[] {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const rawSentences = clean.split(/(?<=[.!?।])\s+/u);
  const out: string[] = [];

  for (const seg of rawSentences) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    if (trimmed.length <= 210) {
      out.push(trimmed);
      continue;
    }
    let remaining = trimmed;
    while (remaining.length > 210) {
      let cut = remaining.lastIndexOf(", ", 200);
      if (cut < 70) cut = remaining.lastIndexOf("; ", 200);
      if (cut < 70) cut = remaining.lastIndexOf(" ", 200);
      if (cut < 40) cut = 200;
      const head = remaining.slice(0, cut + 1).trim();
      if (head) out.push(head);
      remaining = remaining.slice(cut + 1).trim();
    }
    if (remaining) out.push(remaining);
  }
  return out;
}

function buildSpeechChunks(
  items: { paragraphIndex: number; text: string }[]
): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];
  for (const item of items) {
    const sentences = splitTextIntoSentences(item.text);
    for (const sentence of sentences) {
      chunks.push({ paragraphIndex: item.paragraphIndex, text: sentence });
    }
  }
  return chunks;
}

function formatSpeechRate(rate: number): string {
  return Number.isInteger(rate) ? `${rate}.0×` : `${Number(rate.toFixed(2))}×`;
}

export function ReaderWorkspace({
  bookId,
  title: initialTitle,
  author: initialAuthor,
  paragraphs: initialParagraphs,
  initialHighlights,
  embedded = false,
}: ReaderWorkspaceProps) {
  const [activeTool, setActiveTool] = useState<
    "toc" | "search" | "bands" | "notes" | "speech" | null
  >(null);
  const [highlighterOn, setHighlighterOn] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [ribbonMenuOpen, setRibbonMenuOpen] = useState(false);
  const [selectedInk, setSelectedInk] = useState<InkType>("idea");
  const [selectedColorHex, setSelectedColorHex] = useState("#FDE047");
  const [selectedColorLabel, setSelectedColorLabel] = useState("Yellow");

  const [displayTitle, setDisplayTitle] = useState(initialTitle);
  const [displayAuthor, setDisplayAuthor] = useState(initialAuthor);
  const [bookFormat, setBookFormat] = useState<string>(bookId.startsWith("demo-") ? "sample" : "txt");
  const [activeParagraphs, setActiveParagraphs] = useState<string[]>(initialParagraphs);
  const [chapters, setChapters] = useState<ParsedChapter[]>([
    { title: "Ch 1 · Fundamentals", paragraphIndex: 0 },
    { title: "Ch 2 · Habits & Systems", paragraphIndex: Math.min(1, initialParagraphs.length - 1) },
    { title: "Ch 3 · Retention", paragraphIndex: Math.min(2, initialParagraphs.length - 1) },
  ]);
  const [loadingBook, setLoadingBook] = useState(bookId.startsWith("local-"));

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfMode, setPdfMode] = useState<"canvas" | "text">("canvas");
  const [readingLayout, setReadingLayout] = useState<"slides" | "scroll">("slides");
  const [slideState, setSlideState] = useState<{
    index: number;
    dir: "next" | "prev";
    moved: boolean;
  }>({ index: 0, dir: "next", moved: false });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const readingArticleRef = useRef<HTMLElement | null>(null);
  const [slideBudget, setSlideBudget] = useState<SlideLayoutBudget>(DEFAULT_SLIDE_BUDGET);
  const slideBudgetRef = useRef<SlideLayoutBudget>(DEFAULT_SLIDE_BUDGET);

  const [ribbon, setRibbon] = useState<BookRibbon | null>(() => getBookRibbon(bookId));
  const ribbonRef = useRef<BookRibbon | null>(ribbon);
  const [stickyBands, setStickyBands] = useState<StickyBand[]>(() => getBookStickyBands(bookId));
  const [bandDraftLabel, setBandDraftLabel] = useState("");
  const [bandDraftColor, setBandDraftColor] = useState<StickyBandColor>("yellow");
  const [editingBandId, setEditingBandId] = useState<string | null>(null);
  const [editingBandLabel, setEditingBandLabel] = useState("");
  const [scrollParaIndex, setScrollParaIndex] = useState(0);
  const anchorParaRef = useRef(0);
  const activeParagraphsRef = useRef<string[]>(initialParagraphs);
  const chapterStartsRef = useRef<number[]>([]);
  const scrollSaveTimerRef = useRef<number | null>(null);
  const lastActiveFlushRef = useRef<number>(0);
  const pageEnteredAtRef = useRef<number>(0);
  const lastInteractionAtRef = useRef<number>(0);
  const creditedSlidesRef = useRef<Set<number>>(new Set());
  const lastPdfPageTelemetryRef = useRef<number>(1);
  const creditedPdfPagesRef = useRef<Set<number>>(new Set());
  const furthestScrollParaRef = useRef<number>(0);
  const { prefs: workspacePrefs } = useWorkspacePrefs();
  const allowHighlights = workspacePrefs.features.highlightsNotes;
  const allowFlashcards = workspacePrefs.features.flashcardsRevision;
  const allowStickyBands = workspacePrefs.features.stickyBands;
  const allowPdfOcr = workspacePrefs.features.pdfOcr;
  const effectiveHighlighterOn = allowHighlights && highlighterOn;
  const hasBandsStrip = allowStickyBands && stickyBands.length > 0;

  const flushActiveSeconds = useCallback((): number => {
    if (typeof window === "undefined" || typeof document === "undefined") return 0;
    const now = Date.now();
    if (document.visibilityState !== "visible") {
      lastActiveFlushRef.current = now;
      pageEnteredAtRef.current = now;
      return 0;
    }
    if (lastActiveFlushRef.current === 0) {
      lastActiveFlushRef.current = now;
      pageEnteredAtRef.current = now;
      lastInteractionAtRef.current = now;
      return 0;
    }
    // Pause active time if user hasn't interacted or turned pages for > 75s (AFK guard)
    if (lastInteractionAtRef.current > 0 && now - lastInteractionAtRef.current > 75_000) {
      lastActiveFlushRef.current = now;
      return 0;
    }
    const deltaSec = Math.min(75, Math.max(0, Math.floor((now - lastActiveFlushRef.current) / 1000)));
    lastActiveFlushRef.current = now;
    return deltaSec;
  }, []);

  const consumePageDwellSeconds = useCallback((): number => {
    if (typeof window === "undefined" || typeof document === "undefined") return 0;
    const now = Date.now();
    const entered = pageEnteredAtRef.current || now;
    pageEnteredAtRef.current = now;
    lastInteractionAtRef.current = now;
    if (document.visibilityState !== "visible") return 0;
    return Math.min(120, Math.max(0, Math.floor((now - entered) / 1000)));
  }, []);

  useEffect(() => {
    const now = Date.now();
    lastActiveFlushRef.current = now;
    pageEnteredAtRef.current = now;
    lastInteractionAtRef.current = now;

    const markInteractive = () => {
      lastInteractionAtRef.current = Date.now();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        const sec = flushActiveSeconds();
        if (sec > 0) recordReadingActivity({ secondsDelta: sec });
      } else {
        const t = Date.now();
        lastActiveFlushRef.current = t;
        pageEnteredAtRef.current = t;
        lastInteractionAtRef.current = t;
      }
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !loadingBook) {
        const sec = flushActiveSeconds();
        if (sec > 0) recordReadingActivity({ secondsDelta: sec });
      }
    }, 15_000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", markInteractive, { passive: true });
    window.addEventListener("keydown", markInteractive, { passive: true });
    window.addEventListener("wheel", markInteractive, { passive: true });
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", markInteractive);
      window.removeEventListener("keydown", markInteractive);
      window.removeEventListener("wheel", markInteractive);
      const sec = flushActiveSeconds();
      if (sec > 0) recordReadingActivity({ secondsDelta: sec });
    };
  }, [flushActiveSeconds, loadingBook]);

  useEffect(() => {
    ribbonRef.current = ribbon;
  }, [ribbon]);

  useEffect(() => {
    slideBudgetRef.current = slideBudget;
  }, [slideBudget]);

  useEffect(() => {
    activeParagraphsRef.current = activeParagraphs;
  }, [activeParagraphs]);

  useEffect(() => {
    const el = readingArticleRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const scrollRoot = embedded
        ? (el.closest("[data-reader-scroll-root]") as HTMLElement | null)
        : null;
      const viewportH =
        scrollRoot && scrollRoot.clientHeight > 0 ? scrollRoot.clientHeight : window.innerHeight;
      const boxH = el.clientHeight > 0 ? Math.min(el.clientHeight, viewportH) : viewportH;
      const isSmall = el.clientWidth < 640;
      const hPad = isSmall ? 28 : window.innerWidth >= 1024 ? 144 : 128;
      const availWidth = Math.max(260, Math.min(el.clientWidth - hPad, 622));
      const charW = isSmall ? 6.85 : 7.15;
      const lineH = isSmall ? 25.2 : 27.2;
      const nextCharsPerLine = Math.max(38, Math.round(availWidth / charW));
      const baseChrome = isSmall ? 138 : 146;
      const reservedChrome = baseChrome + (hasBandsStrip ? 34 : 0);
      const nextTargetLines = Math.max(10, Math.floor((boxH - reservedChrome) / lineH));

      const prevBudget = slideBudgetRef.current;
      if (
        Math.abs(prevBudget.targetLines - nextTargetLines) >= 1 ||
        Math.abs(prevBudget.charsPerLine - nextCharsPerLine) >= 2
      ) {
        const nextBudget = { targetLines: nextTargetLines, charsPerLine: nextCharsPerLine };
        slideBudgetRef.current = nextBudget;
        setSlideBudget(nextBudget);
        if (activeParagraphsRef.current.length > 0 && anchorParaRef.current > 0) {
          const nextSlides = paginateParagraphs(
            activeParagraphsRef.current,
            nextBudget,
            chapterStartsRef.current
          );
          const remappedIdx = findSlideIndexForParagraph(anchorParaRef.current, nextSlides);
          setSlideState({ index: remappedIdx, dir: "next", moved: false });
        }
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [embedded, hasBandsStrip]);
  const [extractingPdfText, setExtractingPdfText] = useState(false);
  const [extractedPdfForUrl, setExtractedPdfForUrl] = useState<string | null>(null);
  const [ocrCompletedForUrl, setOcrCompletedForUrl] = useState<string | null>(null);
  const [pdfTextNotice, setPdfTextNotice] = useState<"legacy-font" | "scanned" | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const [ocrLang, setOcrLang] = useState("guj+eng");
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgressText, setOcrProgressText] = useState<string | null>(null);
  const [ocrPageStart, setOcrPageStart] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfJumpTarget, setPdfJumpTarget] = useState<{ page: number; seq: number } | null>(null);
  const [pendingDeleteHighlight, setPendingDeleteHighlight] = useState<ReaderHighlight | null>(null);

  // Highlights & margin notes
  const [highlights, setHighlights] = useState<ReaderHighlight[]>(() =>
    getBookHighlights(bookId, initialHighlights)
  );
  const [hlSeq, setHlSeq] = useState(1);
  const [selectionState, setSelectionState] = useState<{
    paragraphIndex: number;
    text: string;
  } | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [editingNoteFor, setEditingNoteFor] = useState<number | null>(null);

  // Search & TTS
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [speechStatus, setSpeechStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [speechRate, setSpeechRate] = useState(1);
  const [speechAutoTurn, setSpeechAutoTurn] = useState(true);
  const [speechVoiceURI, setSpeechVoiceURI] = useState("");
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechChunks, setSpeechChunks] = useState<SpeechChunk[]>([]);
  const [speechChunkIndex, setSpeechChunkIndex] = useState(0);

  const speechStatusRef = useRef<"idle" | "playing" | "paused">("idle");
  const speechRateRef = useRef(1);
  const speechAutoTurnRef = useRef(true);
  const speechVoiceURIRef = useRef("");
  const speechVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speechChunksRef = useRef<SpeechChunk[]>([]);
  const speechChunkIndexRef = useRef(0);
  const speechSlideIndexRef = useRef(0);
  const speechGenRef = useRef(0);
  const speechNeedsRespeakRef = useRef(false);
  const autoTurnSpeechRef = useRef(false);
  const slidesRef = useRef<BookSlide[]>([]);
  const isTextSlidesActiveRef = useRef(true);
  const goToSlideRef = useRef<(nextIndex: number) => void>(() => {});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | undefined;

    async function loadBook() {
      const localContent = await loadLocalBookContent(bookId);
      if (!active) {
        if (localContent?.pdfObjectUrl) URL.revokeObjectURL(localContent.pdfObjectUrl);
        return;
      }

      if (localContent) {
        const savedRibbon = localContent.ribbon ?? getBookRibbon(bookId);
        const targetLayout = savedRibbon?.readingLayout ?? "slides";
        setDisplayTitle(localContent.title);
        setDisplayAuthor(localContent.author);
        setBookFormat(localContent.format);
        setChapters(localContent.chapters);
        setHighlights(localContent.highlights);
        setStickyBands(localContent.stickyBands ?? getBookStickyBands(bookId));
        setRibbon(savedRibbon ?? null);
        ribbonRef.current = savedRibbon ?? null;
        setReadingLayout(targetLayout);

        if (localContent.pdfObjectUrl) {
          objectUrlToRevoke = localContent.pdfObjectUrl;
          setPdfUrl(localContent.pdfObjectUrl);
          const savedPage = Math.max(1, savedRibbon?.pageNumber ?? localContent.currentPage ?? 1);
          setCurrentPage(savedPage);

          if (savedRibbon?.pdfMode === "text") {
            setPdfMode("text");
            setExtractingPdfText(true);
            try {
              const extracted = await extractPdfParagraphs(localContent.pdfObjectUrl);
              if (!active) return;
              const extractedStarts = extracted.chapters.map((c) => c.paragraphIndex);
              activeParagraphsRef.current = extracted.paragraphs;
              chapterStartsRef.current = extractedStarts;
              setActiveParagraphs(extracted.paragraphs);
              setChapters(extracted.chapters);
              setPdfTotalPages(extracted.numPages);
              setExtractedPdfForUrl(localContent.pdfObjectUrl);
              if (extracted.legacyFontDetected) {
                setPdfTextNotice("legacy-font");
                setOcrLang("guj+eng");
                setOcrPageStart(savedPage);
              } else if (extracted.isScanned) {
                setPdfTextNotice("scanned");
                setOcrPageStart(savedPage);
              } else {
                setPdfTextNotice(null);
              }
              const resumePara = Math.max(0, savedRibbon.paragraphIndex ?? 0);
              anchorParaRef.current = resumePara;
              if (resumePara > 0) {
                const targetSlides = paginateParagraphs(
                  extracted.paragraphs,
                  slideBudgetRef.current,
                  extractedStarts
                );
                const targetSlideIdx = findSlideIndexForParagraph(resumePara, targetSlides);
                setSlideState({ index: targetSlideIdx, dir: "next", moved: false });
                setScrollParaIndex(resumePara);
                if (targetLayout === "scroll") {
                  requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                      document
                        .getElementById(`para-${resumePara}`)
                        ?.scrollIntoView({ behavior: "auto", block: "start" });
                    });
                  });
                }
              }
            } catch {
              setPdfMode("canvas");
            } finally {
              if (active) setExtractingPdfText(false);
            }
          } else {
            setPdfMode("canvas");
            if (savedPage > 1) {
              setPdfJumpTarget((prev) => ({ page: savedPage, seq: (prev?.seq ?? 0) + 1 }));
            }
          }
        } else {
          setPdfUrl(null);
          const chStarts = localContent.chapters.map((c) => c.paragraphIndex);
          activeParagraphsRef.current = localContent.paragraphs;
          chapterStartsRef.current = chStarts;
          setActiveParagraphs(localContent.paragraphs);

          const resumePara = Math.max(0, savedRibbon?.paragraphIndex ?? 0);
          anchorParaRef.current = resumePara;
          if (resumePara > 0) {
            const targetSlides = paginateParagraphs(
              localContent.paragraphs,
              slideBudgetRef.current,
              chStarts
            );
            const targetSlideIdx = findSlideIndexForParagraph(resumePara, targetSlides);
            setSlideState({ index: targetSlideIdx, dir: "next", moved: false });
            setScrollParaIndex(resumePara);
            if (targetLayout === "scroll") {
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  document
                    .getElementById(`para-${resumePara}`)
                    ?.scrollIntoView({ behavior: "auto", block: "start" });
                });
              });
            }
            showBriefToast(
              `Resumed at ${savedRibbon?.label ?? `Slide ${targetSlideIdx + 1}`}`
            );
          }
        }
        setLoadingBook(false);
        return;
      }

      if (bookId.startsWith("demo-") || bookId.startsWith("local-")) {
        setLoadingBook(false);
        return;
      }

      const session = await refreshSession();
      if (!session || !active) {
        setLoadingBook(false);
        return;
      }

      try {
        const [{ downloadUrl }, state] = await Promise.all([
          apiFetch<{ downloadUrl: string }>(`/api/books/${bookId}/download-url`),
          apiFetch<{
            progress?: { currentPage: number; totalPages: number } | null;
          }>(`/api/reader/${bookId}/state`),
        ]);
        if (!active) return;
        setBookFormat("pdf");
        setPdfUrl(downloadUrl);
        setPdfMode("canvas");
        const localBands = getBookStickyBands(bookId);
        setStickyBands(localBands);
        const localRib = getBookRibbon(bookId);
        const page = Math.max(1, state.progress?.currentPage ?? localRib?.pageNumber ?? 1);
        setCurrentPage(page);
        if (page > 1) {
          setPdfJumpTarget((prev) => ({ page, seq: (prev?.seq ?? 0) + 1 }));
        }
        if (localRib) {
          setRibbon(localRib);
          ribbonRef.current = localRib;
          if (localRib.readingLayout) setReadingLayout(localRib.readingLayout);
        } else if (state.progress) {
          const pct = Math.round(
            (page / Math.max(1, state.progress.totalPages || 1)) * 100
          );
          const nextRib: BookRibbon = {
            mode: "auto",
            paragraphIndex: 0,
            pageNumber: page,
            progressPercent: pct,
            readingLayout: "slides",
            pdfMode: "canvas",
            label: `Page ${page}`,
            updatedAt: new Date().toISOString(),
          };
          setRibbon(nextRib);
          ribbonRef.current = nextRib;
        }
      } catch {
        // Fallback to sample text if book is not accessible
      } finally {
        if (active) setLoadingBook(false);
      }
    }

    loadBook();
    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [bookId]);

  const handlePdfPageChange = useCallback(
    (page: number, totalPages: number) => {
      setCurrentPage(page);
      setPdfTotalPages(totalPages);
      const pct = Math.round((page / Math.max(1, totalPages)) * 100);
      updateBookReadingProgress(bookId, pct, page, totalPages);
      const prevPage = lastPdfPageTelemetryRef.current;
      const changed = page !== prevPage;
      const dwellSec = changed ? consumePageDwellSeconds() : 0;
      const sec = flushActiveSeconds();
      const validRead = changed && dwellSec >= 4 && !creditedPdfPagesRef.current.has(prevPage);
      if (changed) {
        lastPdfPageTelemetryRef.current = page;
      }
      if (validRead) {
        creditedPdfPagesRef.current.add(prevPage);
      }
      const wordsDelta = validRead ? Math.min(260, Math.round((dwellSec / 60) * 520)) : 0;
      if (validRead || sec > 0) {
        recordReadingActivity({
          pagesDelta: validRead ? 1 : 0,
          wordsDelta,
          secondsDelta: sec,
        });
      }
      if ((ribbonRef.current?.mode ?? "auto") === "auto") {
        const updated: BookRibbon = {
          mode: "auto",
          paragraphIndex: 0,
          pageNumber: page,
          progressPercent: pct,
          readingLayout,
          pdfMode: "canvas",
          label: `Page ${page}`,
          updatedAt: new Date().toISOString(),
        };
        ribbonRef.current = updated;
        setRibbon(updated);
        saveBookRibbon(bookId, updated);
      }
      if (!bookId.startsWith("demo-") && !bookId.startsWith("local-")) {
        apiFetch(`/api/reader/${bookId}/progress`, {
          method: "PUT",
          body: JSON.stringify({ currentPage: page, totalPages }),
        }).catch(() => {});
      }
    },
    [bookId, readingLayout, flushActiveSeconds, consumePageDwellSeconds]
  );

  async function handleSwitchPdfMode(nextMode: "canvas" | "text") {
    if (nextMode === "canvas" && speechStatusRef.current !== "idle") {
      stopSpeech();
    }
    setPdfMode(nextMode);
    if ((ribbonRef.current?.mode ?? "auto") === "auto") {
      const updated: BookRibbon = {
        mode: "auto",
        paragraphIndex: nextMode === "canvas" ? 0 : anchorParaRef.current,
        pageNumber: currentPage,
        progressPercent: ribbonRef.current?.progressPercent ?? 0,
        readingLayout,
        pdfMode: nextMode,
        label: nextMode === "canvas" ? `Page ${currentPage}` : `Slide ${safeSlideIndex + 1}`,
        updatedAt: new Date().toISOString(),
      };
      ribbonRef.current = updated;
      setRibbon(updated);
      saveBookRibbon(bookId, updated);
    }
    if (
      nextMode === "text" &&
      pdfUrl &&
      extractedPdfForUrl !== pdfUrl &&
      ocrCompletedForUrl !== pdfUrl &&
      !extractingPdfText
    ) {
      setExtractingPdfText(true);
      try {
        const extracted = await extractPdfParagraphs(pdfUrl);
        activeParagraphsRef.current = extracted.paragraphs;
        chapterStartsRef.current = extracted.chapters.map((c) => c.paragraphIndex);
        setActiveParagraphs(extracted.paragraphs);
        setChapters(extracted.chapters);
        setPdfTotalPages(extracted.numPages);
        setExtractedPdfForUrl(pdfUrl);
        if (extracted.legacyFontDetected) {
          setPdfTextNotice("legacy-font");
          setOcrLang("guj+eng");
          setOcrPageStart(Math.max(1, currentPage));
        } else if (extracted.isScanned) {
          setPdfTextNotice("scanned");
          setOcrPageStart(Math.max(1, currentPage));
        } else {
          setPdfTextNotice(null);
        }
      } catch {
        showBriefToast("Could not extract text from this PDF.");
      } finally {
        setExtractingPdfText(false);
      }
    }
  }

  async function handleRunPdfOcr() {
    if (!pdfUrl || ocrRunning) return;
    setOcrRunning(true);
    const startPage = Math.max(1, ocrPageStart);
    const endPage = Math.min(pdfTotalPages, startPage + 9);
    setOcrProgressText(`Scanning page 1 of ${Math.max(1, endPage - startPage + 1)}...`);
    try {
      const result = await runPdfOcrPages(pdfUrl, {
        langs: ocrLang,
        startPage,
        endPage,
        onProgress: (done, total) => setOcrProgressText(`Scanning page ${done} of ${total}...`),
      });
      activeParagraphsRef.current = result.paragraphs;
      chapterStartsRef.current = result.chapters.map((c) => c.paragraphIndex);
      setActiveParagraphs(result.paragraphs);
      setChapters(result.chapters);
      setPdfTotalPages(result.numPages);
      setOcrCompletedForUrl(pdfUrl);
      anchorParaRef.current = 0;
      setSlideState({ index: 0, dir: "next", moved: false });
      const nextStart = endPage < result.numPages ? endPage + 1 : 1;
      setOcrPageStart(nextStart);
      showBriefToast(`Converted PDF pages ${startPage}–${endPage} to readable text`);
    } catch {
      showBriefToast("OCR failed for these pages. Please verify internet access for the language pack.");
    } finally {
      setOcrRunning(false);
      setOcrProgressText(null);
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    let mounted = true;
    const timer = window.setTimeout(() => {
      if (!mounted) return;
      try {
        const savedRate = Number.parseFloat(
          window.localStorage.getItem(SPEECH_RATE_STORAGE_KEY) ?? ""
        );
        if (!Number.isNaN(savedRate) && savedRate >= 0.5 && savedRate <= 2) {
          setSpeechRate(savedRate);
          speechRateRef.current = savedRate;
        }
        const savedVoice = window.localStorage.getItem(SPEECH_VOICE_STORAGE_KEY) ?? "";
        if (savedVoice) {
          setSpeechVoiceURI(savedVoice);
          speechVoiceURIRef.current = savedVoice;
        }
        const savedAuto = window.localStorage.getItem(SPEECH_AUTOTURN_STORAGE_KEY);
        if (savedAuto === "0") {
          setSpeechAutoTurn(false);
          speechAutoTurnRef.current = false;
        }
      } catch {
        // Ignore storage read restrictions
      }
      if ("speechSynthesis" in window) {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) {
          setSpeechVoices(list);
          speechVoicesRef.current = list;
        }
      }
    }, 0);

    let onVoicesChanged: (() => void) | null = null;
    if ("speechSynthesis" in window) {
      onVoicesChanged = () => {
        if (!mounted) return;
        const list = window.speechSynthesis.getVoices();
        setSpeechVoices(list);
        speechVoicesRef.current = list;
      };
      window.speechSynthesis.addEventListener("voiceschanged", onVoicesChanged);
    }

    return () => {
      mounted = false;
      window.clearTimeout(timer);
      if (onVoicesChanged && "speechSynthesis" in window) {
        window.speechSynthesis.removeEventListener("voiceschanged", onVoicesChanged);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      speechGenRef.current += 1;
      if (scrollSaveTimerRef.current !== null) {
        window.clearTimeout(scrollSaveTimerRef.current);
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const closeToolPanel = useCallback(() => {
    if (activeTool === "search") {
      setSearchQuery("");
      setActiveMatchIndex(0);
    }
    setActiveTool(null);
  }, [activeTool]);

  function toggleTool(tool: "toc" | "search" | "bands" | "notes" | "speech") {
    setColorPickerOpen(false);
    setRibbonMenuOpen(false);
    if (activeTool === tool) {
      closeToolPanel();
      return;
    }
    if (activeTool === "search") {
      setSearchQuery("");
      setActiveMatchIndex(0);
    }
    setActiveTool(tool);
  }

  function showBriefToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  useEffect(() => {
    if (!activeTool && !colorPickerOpen && !ribbonMenuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeToolPanel();
        setColorPickerOpen(false);
        setRibbonMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTool, colorPickerOpen, ribbonMenuOpen, closeToolPanel]);

  const [vocabDef, setVocabDef] = useState<{ word: string; meaning: string } | null>(null);

  async function handleDefineSelection() {
    if (!selectionState) return;
    const word = selectionState.text.split(/\s+/)[0].replace(/[^a-zA-Z-]/g, "");
    if (!word) return;
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
      if (!res.ok) throw new Error("Not found");
      const data = await res.json();
      const meaning =
        data?.[0]?.meanings?.[0]?.definitions?.[0]?.definition ??
        "Definition saved to your vocabulary list.";
      setVocabDef({ word, meaning });
    } catch {
      setVocabDef({
        word,
        meaning: allowFlashcards
          ? "Saved to your vocabulary list for flashcard review."
          : "Saved to your reading vocabulary list.",
      });
    }
  }

  function saveHighlightItem(
    paragraphIndex: number,
    text: string,
    ink: InkType,
    asFlashcard = false,
    noteText?: string,
    colorHex?: string
  ) {
    const resolvedHex =
      colorHex ?? INK_OPTIONS.find((o) => o.type === ink)?.color ?? selectedColorHex;
    const newItem: ReaderHighlight = {
      id: `hl-${bookId}-${hlSeq}-${highlights.length + 1}`,
      paragraphIndex,
      text,
      ink,
      colorHex: resolvedHex,
      note: noteText?.trim() || undefined,
      isFlashcard: asFlashcard,
    };
    const nextHighlights = [...highlights, newItem];
    setHighlights(nextHighlights);
    saveBookHighlights(bookId, nextHighlights);
    setHlSeq((s) => s + 1);
    recordReadingActivity({ highlightsDelta: 1 });
  }

  function removeHighlight(id: string) {
    const nextHighlights = highlights.filter((h) => h.id !== id);
    setHighlights(nextHighlights);
    saveBookHighlights(bookId, nextHighlights);
    showBriefToast("Highlight removed");
  }

  function handlePickColor(hex: string, ink: InkType, label: string, closeAfter: boolean) {
    setSelectedColorHex(hex);
    setSelectedColorLabel(label);
    setSelectedInk(ink);
    setHighlighterOn(true);
    if (closeAfter) {
      setColorPickerOpen(false);
    }
    if (pdfUrl && pdfMode === "canvas") {
      void handleSwitchPdfMode("text");
    }
    showBriefToast(`${label} highlighter active`);
  }

  function handleHighlighterClick() {
    const next = !highlighterOn;
    setHighlighterOn(next);
    setSelectionState(null);
    if (!next) {
      setColorPickerOpen(false);
      showBriefToast("Highlighter turned off");
      return;
    }
    if (pdfUrl && pdfMode === "canvas") {
      void handleSwitchPdfMode("text");
      showBriefToast(`Switched to Text View · Highlighter ON (${selectedColorLabel})`);
    } else {
      showBriefToast(`Highlighter ON (${selectedColorLabel})`);
    }
  }

  function handleTextSelection(paragraphIndex: number) {
    const sel = window.getSelection()?.toString().trim();
    if (!sel || sel.length < 2) return;

    if (effectiveHighlighterOn) {
      saveHighlightItem(paragraphIndex, sel, selectedInk, false, undefined, selectedColorHex);
      window.getSelection()?.removeAllRanges();
      setSelectionState(null);
      showBriefToast(`Highlighted in ${selectedColorLabel}`);
      return;
    }

    if (sel.length >= 4) {
      setSelectionState({ paragraphIndex, text: sel });
    }
  }

  function addHighlight(ink: InkType, asFlashcard = false) {
    if (!selectionState) return;
    const inkHex = INK_OPTIONS.find((o) => o.type === ink)?.color ?? selectedColorHex;
    saveHighlightItem(
      selectionState.paragraphIndex,
      selectionState.text,
      ink,
      asFlashcard,
      noteDraft,
      inkHex
    );
    setSelectionState(null);
    setNoteDraft("");
    setEditingNoteFor(null);
    window.getSelection()?.removeAllRanges();
    showBriefToast(asFlashcard ? "Saved highlight & created flashcard" : "Highlight saved");
  }

  const chapterStartIndices = useMemo(
    () => chapters.map((ch) => ch.paragraphIndex),
    [chapters]
  );

  useEffect(() => {
    chapterStartsRef.current = chapterStartIndices;
  }, [chapterStartIndices]);

  const slides = useMemo(
    () => paginateParagraphs(activeParagraphs, slideBudget, chapterStartIndices),
    [activeParagraphs, slideBudget, chapterStartIndices]
  );
  const totalSlides = slides.length;
  const safeSlideIndex = Math.min(Math.max(0, slideState.index), Math.max(0, totalSlides - 1));
  const currentSlide = slides[safeSlideIndex] ?? slides[0];
  const isPdfCanvasSlides = Boolean(pdfUrl && pdfMode === "canvas" && readingLayout === "slides");
  const isTextSlidesActive = (!pdfUrl || pdfMode === "text") && readingLayout === "slides";
  const showContentsRail = bookFormat === "epub" || bookId.startsWith("demo-");

  const getChapterTitleForParagraph = useCallback(
    (paraIdx: number) => {
      let current: string | undefined;
      for (let i = 0; i < chapters.length; i++) {
        if (chapters[i].paragraphIndex <= paraIdx) current = chapters[i].title;
      }
      return current;
    },
    [chapters]
  );

  const getCurrentSpotSnapshot = useCallback((): {
    paragraphIndex: number;
    pageNumber?: number;
    progressPercent: number;
    label: string;
  } => {
    if (pdfUrl && pdfMode === "canvas") {
      const pct = Math.round((currentPage / Math.max(1, pdfTotalPages)) * 100);
      return {
        paragraphIndex: 0,
        pageNumber: currentPage,
        progressPercent: pct,
        label: `Page ${currentPage}`,
      };
    }
    if (isTextSlidesActive) {
      const para = currentSlide?.items[0]?.index ?? 0;
      const pct = Math.round(((safeSlideIndex + 1) / Math.max(1, totalSlides)) * 100);
      return {
        paragraphIndex: para,
        progressPercent: pct,
        label: `Slide ${safeSlideIndex + 1}`,
      };
    }
    const para = getTopVisibleParagraphIndex(readingArticleRef.current);
    const pct = Math.round(((para + 1) / Math.max(1, activeParagraphs.length)) * 100);
    const chTitle = getChapterTitleForParagraph(para);
    return {
      paragraphIndex: para,
      progressPercent: pct,
      label: chTitle ?? `Section ${para + 1}`,
    };
  }, [
    pdfUrl,
    pdfMode,
    currentPage,
    pdfTotalPages,
    isTextSlidesActive,
    currentSlide,
    safeSlideIndex,
    totalSlides,
    activeParagraphs.length,
    getChapterTitleForParagraph,
  ]);

  const persistRibbonUpdate = useCallback(
    (next: BookRibbon) => {
      ribbonRef.current = next;
      setRibbon(next);
      saveBookRibbon(bookId, next);
    },
    [bookId]
  );

  const stopSpeech = useCallback(() => {
    speechGenRef.current += 1;
    speechNeedsRespeakRef.current = false;
    speechStatusRef.current = "idle";
    speechChunksRef.current = [];
    speechChunkIndexRef.current = 0;
    setSpeechStatus("idle");
    setSpeechChunks([]);
    setSpeechChunkIndex(0);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakChunkAtRef = useRef<(idx: number, gen: number) => void>(() => {});

  const startSlideSpeechNow = useCallback((slideIdx: number, slideItems: { index: number; text: string }[]) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    speechGenRef.current += 1;
    const gen = speechGenRef.current;
    window.speechSynthesis.cancel();
    const chunks = buildSpeechChunks(
      slideItems.map((it) => ({ paragraphIndex: it.index, text: it.text }))
    );
    if (chunks.length === 0) {
      stopSpeech();
      return;
    }
    speechSlideIndexRef.current = slideIdx;
    speechChunksRef.current = chunks;
    speechChunkIndexRef.current = 0;
    speechNeedsRespeakRef.current = false;
    speechStatusRef.current = "playing";
    setSpeechChunks(chunks);
    setSpeechChunkIndex(0);
    setSpeechStatus("playing");
    window.setTimeout(() => {
      if (speechGenRef.current === gen && speechStatusRef.current === "playing") {
        speakChunkAtRef.current(0, gen);
      }
    }, 60);
  }, [stopSpeech]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.min(Math.max(0, nextIndex), Math.max(0, totalSlides - 1));
      const anchorPara = slides[clamped]?.items[0]?.index ?? 0;
      anchorParaRef.current = anchorPara;
      setSlideState({
        index: clamped,
        dir: clamped >= safeSlideIndex ? "next" : "prev",
        moved: true,
      });
      setSelectionState(null);
      if (autoTurnSpeechRef.current) {
        autoTurnSpeechRef.current = false;
      } else if (clamped !== safeSlideIndex) {
        if (speechStatusRef.current === "playing") {
          startSlideSpeechNow(clamped, slides[clamped]?.items ?? []);
        } else if (speechStatusRef.current === "paused") {
          stopSpeech();
        }
      }
      const pct = Math.round(((clamped + 1) / Math.max(1, totalSlides)) * 100);
      updateBookReadingProgress(bookId, pct, clamped + 1, totalSlides);
      const changed = clamped !== safeSlideIndex;
      const dwellSec = changed ? consumePageDwellSeconds() : 0;
      const sec = flushActiveSeconds();
      const prevText = slides[safeSlideIndex]?.items.map((it) => it.text).join(" ").trim() ?? "";
      const prevWords = prevText ? prevText.split(/\s+/).length : 0;
      const minDwell = prevWords > 30 ? 4 : 2;
      const validRead =
        changed && dwellSec >= minDwell && !creditedSlidesRef.current.has(safeSlideIndex);
      if (validRead) {
        creditedSlidesRef.current.add(safeSlideIndex);
      }
      const wordsDelta = validRead ? Math.min(prevWords, Math.round((dwellSec / 60) * 520)) : 0;
      if (validRead || sec > 0) {
        recordReadingActivity({
          pagesDelta: validRead ? 1 : 0,
          wordsDelta,
          secondsDelta: sec,
        });
      }
      if ((ribbonRef.current?.mode ?? "auto") === "auto") {
        persistRibbonUpdate({
          mode: "auto",
          paragraphIndex: anchorPara,
          progressPercent: pct,
          readingLayout: "slides",
          pdfMode,
          label: `Slide ${clamped + 1}`,
          updatedAt: new Date().toISOString(),
        });
      }
    },
    [bookId, safeSlideIndex, totalSlides, slides, pdfMode, persistRibbonUpdate, flushActiveSeconds, consumePageDwellSeconds, startSlideSpeechNow, stopSpeech]
  );

  const jumpToSpot = useCallback(
    (paragraphIndex: number, pageNumber?: number, toastMsg?: string) => {
      if (pdfUrl && pageNumber !== undefined) {
        if (pdfMode !== "canvas") {
          setPdfMode("canvas");
        }
        setCurrentPage(pageNumber);
        setPdfJumpTarget((prev) => ({ page: pageNumber, seq: (prev?.seq ?? 0) + 1 }));
      } else {
        if (pdfUrl && pageNumber === undefined && pdfMode === "canvas") {
          void handleSwitchPdfMode("text");
        }
        anchorParaRef.current = paragraphIndex;
        if (isTextSlidesActive) {
          const targetSlideIdx = findSlideIndexForParagraph(paragraphIndex, slides);
          goToSlide(targetSlideIdx);
        } else {
          setScrollParaIndex(paragraphIndex);
          requestAnimationFrame(() => {
            document
              .getElementById(`para-${paragraphIndex}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
      }
      setRibbonMenuOpen(false);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        closeToolPanel();
      }
      if (toastMsg) showBriefToast(toastMsg);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pdfUrl, pdfMode, isTextSlidesActive, slides, goToSlide, closeToolPanel]
  );

  function handleToggleReadingLayout() {
    if (speechStatusRef.current !== "idle") {
      stopSpeech();
    }
    const spot = getCurrentSpotSnapshot();
    const nextLayout = readingLayout === "slides" ? "scroll" : "slides";
    anchorParaRef.current = spot.paragraphIndex;
    setReadingLayout(nextLayout);

    if (nextLayout === "slides") {
      if (!pdfUrl || pdfMode === "text") {
        const targetIdx = findSlideIndexForParagraph(spot.paragraphIndex, slides);
        setSlideState({ index: targetIdx, dir: "next", moved: false });
      }
    } else if (!pdfUrl || pdfMode === "text") {
      setScrollParaIndex(spot.paragraphIndex);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document
            .getElementById(`para-${spot.paragraphIndex}`)
            ?.scrollIntoView({ behavior: "auto", block: "start" });
        });
      });
    }

    const currentRibbon = ribbonRef.current;
    if (!currentRibbon || currentRibbon.mode === "auto") {
      persistRibbonUpdate({
        mode: "auto",
        paragraphIndex: spot.paragraphIndex,
        pageNumber: spot.pageNumber,
        progressPercent: spot.progressPercent,
        readingLayout: nextLayout,
        pdfMode,
        label: nextLayout === "slides" ? `Slide ${findSlideIndexForParagraph(spot.paragraphIndex, slides) + 1}` : spot.label,
        updatedAt: new Date().toISOString(),
      });
    } else {
      persistRibbonUpdate({
        ...currentRibbon,
        readingLayout: nextLayout,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  function handleArticleScroll() {
    if (readingLayout !== "scroll" || (pdfUrl && pdfMode === "canvas")) return;
    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current);
    }
    scrollSaveTimerRef.current = window.setTimeout(() => {
      const articleEl = readingArticleRef.current;
      if (!articleEl) return;
      const topPara = getTopVisibleParagraphIndex(articleEl);
      anchorParaRef.current = topPara;
      setScrollParaIndex(topPara);
      const nearBottom =
        articleEl.scrollTop + articleEl.clientHeight >= articleEl.scrollHeight - 28;
      const pct = nearBottom
        ? 100
        : Math.round(((topPara + 1) / Math.max(1, activeParagraphs.length)) * 100);
      updateBookReadingProgress(bookId, pct, topPara + 1, activeParagraphs.length);
      lastInteractionAtRef.current = Date.now();
      const sec = flushActiveSeconds();
      let pagesDelta = 0;
      let wordsDelta = 0;
      if (topPara > furthestScrollParaRef.current) {
        const dwellSec = consumePageDwellSeconds();
        const advancedText = activeParagraphs
          .slice(furthestScrollParaRef.current, topPara)
          .join(" ")
          .trim();
        const rawWords = advancedText ? advancedText.split(/\s+/).length : 0;
        const minDwell = rawWords > 30 ? 4 : 2;
        if (dwellSec >= minDwell) {
          wordsDelta = Math.min(rawWords, Math.round((dwellSec / 60) * 520));
          pagesDelta = Math.max(1, Math.round((topPara - furthestScrollParaRef.current) / 3));
        }
        furthestScrollParaRef.current = topPara;
      }
      if (pagesDelta > 0 || wordsDelta > 0 || sec > 0) {
        recordReadingActivity({
          pagesDelta,
          wordsDelta,
          secondsDelta: sec,
        });
      }
      if ((ribbonRef.current?.mode ?? "auto") === "auto") {
        const chTitle = getChapterTitleForParagraph(topPara);
        persistRibbonUpdate({
          mode: "auto",
          paragraphIndex: topPara,
          progressPercent: pct,
          readingLayout: "scroll",
          pdfMode,
          label: chTitle ?? `Section ${topPara + 1}`,
          updatedAt: new Date().toISOString(),
        });
      }
    }, 280);
  }

  function handleSetRibbonMode(mode: "auto" | "pinned") {
    const spot = getCurrentSpotSnapshot();
    persistRibbonUpdate({
      mode,
      paragraphIndex: spot.paragraphIndex,
      pageNumber: spot.pageNumber,
      progressPercent: spot.progressPercent,
      readingLayout,
      pdfMode,
      label: spot.label,
      updatedAt: new Date().toISOString(),
    });
    setRibbonMenuOpen(false);
    showBriefToast(
      mode === "pinned"
        ? `Red ribbon placed at ${spot.label}`
        : "Switched to auto-follow reading"
    );
  }

  function handleRemoveRibbon() {
    ribbonRef.current = null;
    setRibbon(null);
    clearBookRibbon(bookId);
    setRibbonMenuOpen(false);
    showBriefToast("Red ribbon removed");
  }

  function handleAddStickyBand() {
    const spot = getCurrentSpotSnapshot();
    const label = bandDraftLabel.trim() || spot.label;
    const nextBand: StickyBand = {
      id: `band-${bookId}-${Date.now()}-${stickyBands.length}`,
      color: bandDraftColor,
      label,
      paragraphIndex: spot.paragraphIndex,
      pageNumber: spot.pageNumber,
      createdAt: new Date().toISOString(),
    };
    const next = [...stickyBands, nextBand];
    setStickyBands(next);
    saveBookStickyBands(bookId, next);
    setBandDraftLabel("");
    recordReadingActivity({ bandsDelta: 1 });
    showBriefToast(`Stuck "${nextBand.label}" band`);
  }

  function handleUpdateStickyBand(
    bandId: string,
    patch: Partial<Pick<StickyBand, "label" | "color">>
  ) {
    const next = stickyBands.map((b) =>
      b.id === bandId
        ? {
            ...b,
            label: patch.label !== undefined ? patch.label.trim() || b.label : b.label,
            color: patch.color ?? b.color,
          }
        : b
    );
    setStickyBands(next);
    saveBookStickyBands(bookId, next);
    setEditingBandId(null);
    setEditingBandLabel("");
  }

  function handleRemoveStickyBand(bandId: string) {
    const next = stickyBands.filter((b) => b.id !== bandId);
    setStickyBands(next);
    saveBookStickyBands(bookId, next);
    if (editingBandId === bandId) setEditingBandId(null);
    showBriefToast("Sticky band peeled off");
  }

  function isBandOnCurrentPage(band: StickyBand): boolean {
    if (pdfUrl && pdfMode === "canvas") {
      return band.pageNumber !== undefined && band.pageNumber === currentPage;
    }
    if (isTextSlidesActive) {
      return findSlideIndexForParagraph(band.paragraphIndex, slides) === safeSlideIndex;
    }
    return Math.abs(scrollParaIndex - band.paragraphIndex) <= 1;
  }

  const isOnRibbonSpot = useMemo(() => {
    if (!ribbon) return true;
    if (pdfUrl && pdfMode === "canvas") {
      return (ribbon.pageNumber ?? 1) === currentPage;
    }
    if (isTextSlidesActive) {
      return findSlideIndexForParagraph(ribbon.paragraphIndex, slides) === safeSlideIndex;
    }
    return Math.abs(scrollParaIndex - ribbon.paragraphIndex) <= 2;
  }, [ribbon, pdfUrl, pdfMode, currentPage, isTextSlidesActive, slides, safeSlideIndex, scrollParaIndex]);

  const isAwayFromPinnedRibbon = Boolean(ribbon && ribbon.mode === "pinned" && !isOnRibbonSpot);

  useEffect(() => {
    if (!isTextSlidesActive) return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (window.getSelection()?.toString().trim()) return;
      if (e.key === "ArrowRight" && safeSlideIndex < totalSlides - 1) {
        e.preventDefault();
        goToSlide(safeSlideIndex + 1);
      } else if (e.key === "ArrowLeft" && safeSlideIndex > 0) {
        e.preventDefault();
        goToSlide(safeSlideIndex - 1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isTextSlidesActive, safeSlideIndex, totalSlides, goToSlide]);

  useEffect(() => {
    slidesRef.current = slides;
    isTextSlidesActiveRef.current = isTextSlidesActive;
    goToSlideRef.current = goToSlide;
    speechRateRef.current = speechRate;
    speechVoiceURIRef.current = speechVoiceURI;
    speechAutoTurnRef.current = speechAutoTurn;
    speechVoicesRef.current = speechVoices;
  }, [slides, isTextSlidesActive, goToSlide, speechRate, speechVoiceURI, speechAutoTurn, speechVoices]);

  useEffect(() => {
    speakChunkAtRef.current = (idx: number, gen: number) => {
      if (gen !== speechGenRef.current || speechStatusRef.current !== "playing") return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

      const chunks = speechChunksRef.current;
      if (idx >= chunks.length) {
        if (
          isTextSlidesActiveRef.current &&
          speechAutoTurnRef.current &&
          speechSlideIndexRef.current < slidesRef.current.length - 1
        ) {
          let nextIdx = speechSlideIndexRef.current + 1;
          while (nextIdx < slidesRef.current.length) {
            const nextChunks = buildSpeechChunks(
              (slidesRef.current[nextIdx]?.items ?? []).map((it) => ({
                paragraphIndex: it.index,
                text: it.text,
              }))
            );
            if (nextChunks.length > 0) {
              autoTurnSpeechRef.current = true;
              goToSlideRef.current(nextIdx);
              speechSlideIndexRef.current = nextIdx;
              speechChunksRef.current = nextChunks;
              speechChunkIndexRef.current = 0;
              setSpeechChunks(nextChunks);
              setSpeechChunkIndex(0);
              window.setTimeout(() => {
                if (gen === speechGenRef.current && speechStatusRef.current === "playing") {
                  speakChunkAtRef.current(0, gen);
                }
              }, 80);
              return;
            }
            nextIdx += 1;
          }
        }
        speechStatusRef.current = "idle";
        speechChunkIndexRef.current = 0;
        setSpeechStatus("idle");
        setSpeechChunkIndex(0);
        showBriefToast("Finished reading aloud");
        return;
      }

      const chunk = chunks[idx];
      speechChunkIndexRef.current = idx;
      setSpeechChunkIndex(idx);

      if (!isTextSlidesActiveRef.current) {
        const paraEl = document.getElementById(`para-${chunk.paragraphIndex}`);
        if (paraEl) {
          const rect = paraEl.getBoundingClientRect();
          if (rect.top < 70 || rect.bottom > window.innerHeight - 70) {
            paraEl.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
      }

      const utterance = new SpeechSynthesisUtterance(chunk.text);
      utterance.rate = speechRateRef.current;
      if (speechVoiceURIRef.current) {
        const chosen = speechVoicesRef.current.find(
          (v) => v.voiceURI === speechVoiceURIRef.current
        );
        if (chosen) utterance.voice = chosen;
      }

      utterance.onstart = () => {
        if (gen !== speechGenRef.current) return;
        lastInteractionAtRef.current = Date.now();
      };
      utterance.onend = () => {
        if (gen !== speechGenRef.current || speechStatusRef.current !== "playing") return;
        speakChunkAtRef.current(idx + 1, gen);
      };
      utterance.onerror = (ev) => {
        if (gen !== speechGenRef.current) return;
        if (ev.error === "canceled" || ev.error === "interrupted") return;
        speechStatusRef.current = "idle";
        setSpeechStatus("idle");
        showBriefToast("Read aloud interrupted by browser speech engine.");
      };

      window.speechSynthesis.speak(utterance);
    };
  }, []);

  function startSpeech() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showBriefToast("Text-to-speech is not supported in this browser.");
      return;
    }
    if (pdfUrl && pdfMode === "canvas") {
      showBriefToast("Switch to Text View first to read PDF text aloud.");
      return;
    }
    const items = isTextSlidesActive
      ? (currentSlide?.items ?? []).map((item) => ({
          paragraphIndex: item.index,
          text: item.text,
        }))
      : activeParagraphs
          .map((text, index) => ({ paragraphIndex: index, text }))
          .filter((item) => item.paragraphIndex >= scrollParaIndex);

    const chunks = buildSpeechChunks(items);
    if (chunks.length === 0) {
      showBriefToast("No readable text found on this page.");
      return;
    }

    speechGenRef.current += 1;
    const gen = speechGenRef.current;
    window.speechSynthesis.cancel();
    speechSlideIndexRef.current = safeSlideIndex;
    speechChunksRef.current = chunks;
    speechChunkIndexRef.current = 0;
    speechNeedsRespeakRef.current = false;
    speechStatusRef.current = "playing";
    setSpeechChunks(chunks);
    setSpeechChunkIndex(0);
    setSpeechStatus("playing");
    speakChunkAtRef.current(0, gen);
  }

  function pauseSpeech() {
    if (speechStatusRef.current !== "playing") return;
    speechStatusRef.current = "paused";
    setSpeechStatus("paused");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
      speechNeedsRespeakRef.current = !window.speechSynthesis.paused;
    }
  }

  function resumeSpeech() {
    if (speechStatusRef.current === "idle") {
      startSpeech();
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    speechStatusRef.current = "playing";
    setSpeechStatus("playing");
    lastInteractionAtRef.current = Date.now();
    if (
      !speechNeedsRespeakRef.current &&
      window.speechSynthesis.paused &&
      window.speechSynthesis.speaking
    ) {
      window.speechSynthesis.resume();
    } else {
      speechNeedsRespeakRef.current = false;
      speechGenRef.current += 1;
      const gen = speechGenRef.current;
      window.speechSynthesis.cancel();
      speakChunkAtRef.current(speechChunkIndexRef.current, gen);
    }
  }

  function resyncSpeechAfterAdjustment(targetIdx = speechChunkIndexRef.current) {
    if (speechStatusRef.current === "playing") {
      speechGenRef.current += 1;
      const gen = speechGenRef.current;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      speechNeedsRespeakRef.current = false;
      speakChunkAtRef.current(targetIdx, gen);
    } else if (speechStatusRef.current === "paused") {
      speechGenRef.current += 1;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      speechNeedsRespeakRef.current = true;
    }
  }

  function stepSpeechChunk(delta: -1 | 1) {
    if (speechChunksRef.current.length === 0) {
      startSpeech();
      return;
    }
    const nextIdx = Math.min(
      Math.max(0, speechChunkIndexRef.current + delta),
      speechChunksRef.current.length - 1
    );
    speechChunkIndexRef.current = nextIdx;
    setSpeechChunkIndex(nextIdx);
    resyncSpeechAfterAdjustment(nextIdx);
  }

  function updateSpeechRate(nextRate: number) {
    const clamped = Math.min(2, Math.max(0.5, Math.round(nextRate * 20) / 20));
    setSpeechRate(clamped);
    speechRateRef.current = clamped;
    try {
      window.localStorage.setItem(SPEECH_RATE_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage error
    }
    resyncSpeechAfterAdjustment();
  }

  function updateSpeechVoice(nextVoiceURI: string) {
    setSpeechVoiceURI(nextVoiceURI);
    speechVoiceURIRef.current = nextVoiceURI;
    try {
      if (nextVoiceURI) {
        window.localStorage.setItem(SPEECH_VOICE_STORAGE_KEY, nextVoiceURI);
      } else {
        window.localStorage.removeItem(SPEECH_VOICE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
    resyncSpeechAfterAdjustment();
  }

  function toggleSpeechAutoTurn() {
    const next = !speechAutoTurn;
    setSpeechAutoTurn(next);
    speechAutoTurnRef.current = next;
    try {
      window.localStorage.setItem(SPEECH_AUTOTURN_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  }

  function handleSpeechDockClick() {
    setColorPickerOpen(false);
    setRibbonMenuOpen(false);
    if (activeTool === "speech") {
      closeToolPanel();
      return;
    }
    if (activeTool === "search") {
      setSearchQuery("");
      setActiveMatchIndex(0);
    }
    setActiveTool("speech");
    if (speechStatusRef.current === "idle" && !(pdfUrl && pdfMode === "canvas")) {
      startSpeech();
    }
  }

  const searchOccurrences = useMemo(
    () => collectSearchOccurrences(searchQuery, isTextSlidesActive, slides, activeParagraphs),
    [searchQuery, isTextSlidesActive, slides, activeParagraphs]
  );

  const safeActiveMatchIndex =
    searchOccurrences.length > 0
      ? Math.min(Math.max(0, activeMatchIndex), searchOccurrences.length - 1)
      : -1;
  const activeOccurrence =
    safeActiveMatchIndex >= 0 ? searchOccurrences[safeActiveMatchIndex] : null;

  const scrollActiveSearchMatchIntoView = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const activeMark = readingArticleRef.current?.querySelector(
          '[data-active-search-match="true"]'
        ) as HTMLElement | null;
        activeMark?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }, []);

  const stepSearchMatch = useCallback(
    (delta: 1 | -1) => {
      if (searchOccurrences.length === 0) return;
      const base = safeActiveMatchIndex >= 0 ? safeActiveMatchIndex : 0;
      const nextIdx = (base + delta + searchOccurrences.length) % searchOccurrences.length;
      setActiveMatchIndex(nextIdx);
      const occ = searchOccurrences[nextIdx];
      if (isTextSlidesActive && occ.slideIndex !== safeSlideIndex) {
        goToSlide(occ.slideIndex);
      }
      scrollActiveSearchMatchIntoView();
    },
    [
      searchOccurrences,
      safeActiveMatchIndex,
      isTextSlidesActive,
      safeSlideIndex,
      goToSlide,
      scrollActiveSearchMatchIntoView,
    ]
  );

  function handleSearchQueryChange(nextValue: string) {
    setSearchQuery(nextValue);
    const nextMatches = collectSearchOccurrences(
      nextValue,
      isTextSlidesActive,
      slides,
      activeParagraphs
    );
    if (nextMatches.length === 0) {
      setActiveMatchIndex(0);
      return;
    }

    if (isTextSlidesActive) {
      const forwardIdx = nextMatches.findIndex((m) => m.slideIndex >= safeSlideIndex);
      const targetIdx = forwardIdx !== -1 ? forwardIdx : 0;
      setActiveMatchIndex(targetIdx);
      const targetSlide = nextMatches[targetIdx].slideIndex;
      if (targetSlide !== safeSlideIndex) {
        goToSlide(targetSlide);
      }
      scrollActiveSearchMatchIntoView();
      return;
    }

    const scrollRoot = readingArticleRef.current;
    const viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0;
    const visibleIdx = nextMatches.findIndex((m) => {
      const pEl = document.getElementById(`para-${m.paragraphIndex}`);
      return pEl ? pEl.getBoundingClientRect().bottom >= viewportTop : false;
    });
    const targetIdx = visibleIdx !== -1 ? visibleIdx : 0;
    setActiveMatchIndex(targetIdx);
    scrollActiveSearchMatchIntoView();
  }

  const activeChapterIndex = useMemo(() => {
    if (chapters.length === 0) return -1;
    const refPara = isTextSlidesActive
      ? (currentSlide?.items[currentSlide.items.length - 1]?.index ?? 0)
      : scrollParaIndex;
    let current = 0;
    for (let i = 0; i < chapters.length; i++) {
      if (chapters[i].paragraphIndex <= refPara) current = i;
    }
    return current;
  }, [chapters, isTextSlidesActive, currentSlide, scrollParaIndex]);

  function renderTocList(onAfterJump?: () => void) {
    if (chapters.length === 0) {
      return (
        <div className="space-y-2.5">
          <p className="rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)]">
            No sections detected yet.
          </p>
          {pdfUrl && pdfMode === "canvas" && (
            <button
              type="button"
              onClick={() => {
                void handleSwitchPdfMode("text");
                onAfterJump?.();
              }}
              className="inline-flex min-h-[36px] w-full items-center justify-center rounded-[9px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
            >
              Load sections from PDF
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-1">
        {chapters.map((ch, idx) => {
          const isCurrent = idx === activeChapterIndex;
          const targetSlideIdx = slides.findIndex((s) =>
            s.items.some((item) => item.index >= ch.paragraphIndex)
          );
          const slideLabelNum = Math.max(1, targetSlideIdx + 1);
          return (
            <button
              key={`${idx}-${ch.paragraphIndex}-${ch.title}`}
              type="button"
              onClick={() => {
                if (pdfUrl && pdfMode === "canvas") {
                  void handleSwitchPdfMode("text");
                }
                if (isTextSlidesActive) {
                  goToSlide(targetSlideIdx === -1 ? 0 : targetSlideIdx);
                } else {
                  const el = document.getElementById(`para-${ch.paragraphIndex}`);
                  el?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
                onAfterJump?.();
              }}
              aria-current={isCurrent ? "location" : undefined}
              className={`flex w-full items-center justify-between gap-2 rounded-r-[9px] border-l-2 px-3 py-2 text-left text-xs transition-colors ${
                isCurrent
                  ? "border-[var(--accent)] bg-[var(--surface-2)]/80 font-semibold text-[var(--text)]"
                  : "border-transparent font-medium text-[var(--muted)] hover:border-[var(--border)] hover:bg-[var(--surface-2)]/45 hover:text-[var(--text)]"
              }`}
            >
              <span className="line-clamp-2">{ch.title}</span>
              {isTextSlidesActive && (
                <span className="shrink-0 font-mono text-[10px] text-[var(--muted)] tabular-nums">
                  {slideLabelNum}
                </span>
              )}
            </button>
          );
        })}
        {pdfUrl && pdfMode === "canvas" && (
          <p className="pt-2 text-[11px] text-[var(--muted)]">
            Viewing PDF Page {currentPage}. Select a section above or switch to Text View.
          </p>
        )}
      </div>
    );
  }

  function getMarkStyle(hl: ReaderHighlight): React.CSSProperties | undefined {
    if (!hl.colorHex) return undefined;
    return {
      backgroundColor: hexToRgba(hl.colorHex, 0.34),
      boxShadow: `inset 0 -2px 0 ${hexToRgba(hl.colorHex, 0.78)}`,
    };
  }

  function renderTextWithSearch(
    segment: string,
    query: string,
    keyPrefix: string,
    segmentBaseOffset = 0,
    activeCharOffset?: number
  ): React.ReactNode {
    const q = query.trim();
    if (!q) return segment;
    const lowerSeg = segment.toLowerCase();
    const lowerQ = q.toLowerCase();
    const out: React.ReactNode[] = [];
    let pos = 0;
    let matchIdx = 0;

    while (pos < segment.length) {
      const hit = lowerSeg.indexOf(lowerQ, pos);
      if (hit === -1) {
        out.push(segment.slice(pos));
        break;
      }
      if (hit > pos) {
        out.push(segment.slice(pos, hit));
      }
      const isActiveMatch =
        activeCharOffset !== undefined && segmentBaseOffset + hit === activeCharOffset;
      out.push(
        <mark
          key={`${keyPrefix}-sq-${matchIdx++}`}
          data-active-search-match={isActiveMatch ? "true" : undefined}
          className={
            isActiveMatch
              ? "rounded-[3px] bg-[var(--accent)] px-1 font-semibold text-[var(--accent-fg)] ring-2 ring-[var(--text)]/40"
              : "rounded-[3px] bg-[var(--accent)]/25 px-0.5 font-medium text-inherit ring-1 ring-[var(--accent)]/60"
          }
        >
          {segment.slice(hit, hit + q.length)}
        </mark>
      );
      pos = hit + q.length;
    }

    return out.length === 1 ? out[0] : <Fragment key={keyPrefix}>{out}</Fragment>;
  }

  function renderParagraphWithHighlights(text: string, idx: number, itemIdx: number) {
    const trimmedSearch = activeTool === "search" ? searchQuery.trim() : "";
    const activeCharOffset =
      trimmedSearch &&
      activeOccurrence &&
      (isTextSlidesActive
        ? activeOccurrence.slideIndex === safeSlideIndex && activeOccurrence.itemIdx === itemIdx
        : activeOccurrence.paragraphIndex === idx)
        ? activeOccurrence.charOffset
        : undefined;

    const pHighlights = allowHighlights ? highlights.filter((h) => h.paragraphIndex === idx) : [];
    if (pHighlights.length === 0) {
      return renderTextWithSearch(text, trimmedSearch, `p${idx}`, 0, activeCharOffset);
    }

    const ranges: { start: number; end: number; hl: ReaderHighlight }[] = [];
    for (const hl of pHighlights) {
      const needle = hl.text.endsWith("...") ? hl.text.slice(0, -3) : hl.text;
      if (!needle) continue;
      const pos = text.indexOf(needle);
      if (pos !== -1) {
        ranges.push({ start: pos, end: pos + needle.length, hl });
      }
    }

    if (ranges.length === 0) {
      const original = activeParagraphs[idx] ?? "";
      if (text.length !== original.length) {
        return renderTextWithSearch(text, trimmedSearch, `p${idx}`, 0, activeCharOffset);
      }
      const first = pHighlights[0];
      return (
        <mark
          className={`ink-mark ${first.colorHex ? "" : `ink-${first.ink}`} text-inherit`}
          style={getMarkStyle(first)}
        >
          {renderTextWithSearch(text, trimmedSearch, `p${idx}-m0`, 0, activeCharOffset)}
        </mark>
      );
    }

    ranges.sort((a, b) => a.start - b.start || b.end - a.end);
    const parts: React.ReactNode[] = [];
    let cursor = 0;

    for (const r of ranges) {
      if (r.start < cursor) continue;
      if (r.start > cursor) {
        parts.push(
          renderTextWithSearch(
            text.slice(cursor, r.start),
            trimmedSearch,
            `p${idx}-g${cursor}`,
            cursor,
            activeCharOffset
          )
        );
      }
      parts.push(
        <mark
          key={r.hl.id}
          className={`ink-mark ${r.hl.colorHex ? "" : `ink-${r.hl.ink}`} text-inherit`}
          style={getMarkStyle(r.hl)}
        >
          {renderTextWithSearch(
            text.slice(r.start, r.end),
            trimmedSearch,
            `p${idx}-${r.hl.id}`,
            r.start,
            activeCharOffset
          )}
        </mark>
      );
      cursor = r.end;
    }

    if (cursor < text.length) {
      parts.push(
        renderTextWithSearch(
          text.slice(cursor),
          trimmedSearch,
          `p${idx}-t${cursor}`,
          cursor,
          activeCharOffset
        )
      );
    }

    return <>{parts}</>;
  }

  return (
    <div
      className={
        embedded
          ? "flex flex-1 h-full min-h-0 flex-col overflow-hidden"
          : "flex h-dvh min-h-0 flex-col overflow-hidden"
      }
    >
      {/* Main Study Desk Workspace */}
      <div className="flex min-h-0 w-full flex-1 flex-col sm:flex-row">
        {/* Left Table of Contents Rail (Shown for Books Only) */}
        {showContentsRail && (
          <aside
            aria-label="Table of contents"
            className={`hidden lg:flex h-full min-h-0 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]/30 ${
              embedded ? "w-56 xl:w-64" : "w-64 xl:w-72"
            }`}
          >
            <div
              className={`flex h-full min-h-0 flex-col overflow-y-auto overscroll-contain ${
                embedded ? "px-4 py-4" : "px-5 py-6"
              }`}
            >
              <p className="mb-3 shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
                Contents
              </p>
              <div className="flex-1">{renderTocList()}</div>
            </div>
          </aside>
        )}

        {/* Clean Borderless Reading Flow */}
        <article
          ref={readingArticleRef}
          data-reader-article-scroll="true"
          onScroll={handleArticleScroll}
          className={`relative mx-auto flex w-full min-h-0 min-w-0 flex-1 flex-col overscroll-contain ${
            isPdfCanvasSlides
              ? "overflow-hidden px-3.5 pt-3 pb-2.5 sm:pl-8 sm:pr-24 lg:pr-28 sm:py-4"
              : isTextSlidesActive
                ? "overflow-y-auto px-3.5 pt-3 pb-3 sm:pl-8 sm:pr-24 lg:pr-28 sm:py-5"
                : "overflow-y-auto px-3.5 py-4 sm:pl-8 sm:pr-24 lg:pr-28 sm:py-6"
          }`}
        >
          <div
            className="mx-auto flex w-full min-h-full flex-1 flex-col"
            style={{ maxWidth: pdfUrl && pdfMode === "canvas" ? "100%" : "74ch" }}
          >
            <div
              className={`relative flex shrink-0 justify-between gap-2 sm:gap-4 ${
                (isTextSlidesActive && safeSlideIndex > 0) || isPdfCanvasSlides
                  ? "items-center border-b border-[var(--border)]/70 pb-2"
                  : "items-start"
              }`}
            >
              {(isTextSlidesActive && safeSlideIndex > 0) || isPdfCanvasSlides ? (
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="truncate font-serif text-sm font-semibold text-[var(--text)]">
                    {displayTitle}
                  </span>
                  <span className="truncate text-xs text-[var(--muted)]">{displayAuthor}</span>
                  {isTextSlidesActive ? (
                    <span className="font-mono text-[11px] font-medium text-[var(--accent)] tabular-nums">
                      · Slide {safeSlideIndex + 1} of {totalSlides}
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] font-medium text-[var(--accent)] tabular-nums">
                      · PDF Page View
                    </span>
                  )}
                </div>
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                      {bookId.startsWith("demo-")
                        ? "Sample Book · Study Desk"
                        : `${bookFormat.toUpperCase()} Document${pdfUrl ? (pdfMode === "canvas" ? " · Page View" : " · Text & Highlights") : ""}`}
                    </p>
                    {isTextSlidesActive && (
                      <span className="font-mono text-[11px] font-medium text-[var(--accent)] tabular-nums">
                        Slide {safeSlideIndex + 1} of {totalSlides}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 sm:mt-2 font-serif text-[20px] sm:text-3xl font-semibold leading-snug text-[var(--text)]">
                    {displayTitle}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">{displayAuthor}</p>
                </div>
              )}

              {/* Silk Reading Ribbon & Jump-Back Action */}
              <div className="relative flex shrink-0 items-center gap-1.5">
                {isAwayFromPinnedRibbon && ribbon && (
                  <button
                    type="button"
                    onClick={() =>
                      jumpToSpot(
                        ribbon.paragraphIndex,
                        ribbon.pageNumber,
                        `Returned to locked ribbon (${ribbon.label ?? "saved spot"})`
                      )
                    }
                    title={`Jump back to locked ribbon (${ribbon.label ?? "saved page"})`}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-[#B83A3A]/45 bg-[#B83A3A]/12 px-2.5 text-[11px] font-semibold text-[#B83A3A] dark:text-[#FCA5A5] hover:bg-[#B83A3A]/20 transition-colors"
                  >
                    <CornerUpLeft className="h-3 w-3 shrink-0" strokeWidth={2} />
                    <span className="hidden sm:inline">Ribbon · {ribbon.label ?? "Jump"}</span>
                    <span className="sm:hidden">Ribbon</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    closeToolPanel();
                    setColorPickerOpen(false);
                    setRibbonMenuOpen((v) => !v);
                  }}
                  aria-expanded={ribbonMenuOpen}
                  aria-label={
                    ribbon?.mode === "pinned"
                      ? `Red ribbon locked at ${ribbon.label ?? "saved spot"}`
                      : "Place red reading ribbon"
                  }
                  title={
                    ribbon?.mode === "pinned"
                      ? `Red ribbon locked at ${ribbon.label ?? "saved spot"} · Click for options`
                      : "No locked ribbon (auto-resumes where you stopped) · Click to mark red ribbon"
                  }
                  className="group relative inline-flex h-9 w-8 items-start justify-center pt-0.5 transition-transform hover:scale-105"
                >
                  {ribbon?.mode === "pinned" ? (
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-5.5 items-center justify-center shadow-sm transition-colors ${
                        isOnRibbonSpot
                          ? "bg-[#B83A3A] text-[#FAF7F0]"
                          : "bg-[#B83A3A]/80 text-[#FAF7F0] ring-1 ring-[#B83A3A]"
                      }`}
                      style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)" }}
                    >
                      <Lock className="h-2.5 w-2.5 -mt-1" strokeWidth={2.25} />
                    </span>
                  ) : (
                    <svg
                      viewBox="0 0 22 30"
                      className="h-7.5 w-5.5 drop-shadow-xs transition-colors"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 1.5H19V28L11 21.8L3 28V1.5Z"
                        className="fill-[var(--surface-2)] stroke-[var(--eyebrow)] group-hover:fill-[var(--eyebrow)]/15"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </button>

                {ribbonMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setRibbonMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="dialog"
                      aria-label="Silk reading ribbon"
                      className="absolute right-0 top-full z-50 mt-2 w-[min(calc(100vw-2.5rem),17.5rem)] rounded-[14px] border border-[var(--border)] bg-[var(--surface)]/95 p-3 shadow-[var(--shadow-lift)] backdrop-blur-md dialog-enter"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
                            Silk Reading Ribbon
                          </p>
                          <p className="mt-0.5 truncate text-xs font-medium text-[var(--text)]">
                            {ribbon?.mode === "pinned"
                              ? `Red ribbon locked at ${ribbon.label ?? "saved spot"}`
                              : `Auto-resumes reading (${ribbon?.label ?? getCurrentSpotSnapshot().label})`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRibbonMenuOpen(false)}
                          aria-label="Close ribbon menu"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2.5 space-y-1.5">
                        {ribbon?.mode === "pinned" ? (
                          <>
                            {!isOnRibbonSpot && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    jumpToSpot(
                                      ribbon.paragraphIndex,
                                      ribbon.pageNumber,
                                      `Returned to ribbon (${ribbon.label ?? "saved spot"})`
                                    )
                                  }
                                  className="flex min-h-[38px] w-full items-center gap-2 rounded-[9px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                                >
                                  <CornerUpLeft className="h-3.5 w-3.5 shrink-0" />
                                  <span>Jump to Ribbon ({ribbon.label ?? "Saved"})</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetRibbonMode("pinned")}
                                  className="flex min-h-[38px] w-full items-center gap-2 rounded-[9px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
                                >
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#B83A3A]" />
                                  <span>Move Ribbon Here</span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={handleRemoveRibbon}
                              className="flex min-h-[38px] w-full items-center gap-2 rounded-[9px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-medium text-[var(--danger-text)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Remove Red Ribbon</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetRibbonMode("pinned")}
                            className="flex min-h-[38px] w-full items-center gap-2 rounded-[9px] bg-[#B83A3A] px-3 text-xs font-semibold text-[#FAF7F0] hover:bg-[#9E2F2F]"
                          >
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>Mark Red Ribbon Here</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => jumpToSpot(0, pdfUrl ? 1 : undefined, "Jumped to start")}
                          className="flex min-h-[36px] w-full items-center gap-2 rounded-[9px] px-3 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                          <span>Go to Start of Book</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Peeking Writable Sticky Bands Strip (Works cleanly across all screens) */}
            {allowStickyBands && stickyBands.length > 0 && (
              <div
                aria-label="Pinned sticky bands"
                className="mt-2 flex shrink-0 items-center gap-1.5 overflow-x-auto pb-1"
              >
                {stickyBands.map((band) => {
                  const theme = STICKY_BAND_THEMES[band.color];
                  const activeHere = isBandOnCurrentPage(band);
                  return (
                    <button
                      key={band.id}
                      type="button"
                      onClick={() =>
                        jumpToSpot(
                          band.paragraphIndex,
                          band.pageNumber,
                          `Opened "${band.label}" band`
                        )
                      }
                      title={`${band.label}${band.pageNumber ? ` · Page ${band.pageNumber}` : ""}`}
                      style={{
                        backgroundColor: theme.tabBg,
                        color: theme.textColor,
                        borderColor: theme.border,
                      }}
                      className={`inline-flex max-w-[10.5rem] shrink-0 items-center overflow-hidden rounded-[6px] border text-[11px] font-semibold transition-transform hover:-translate-y-0.5 ${
                        activeHere
                          ? "ring-2 ring-[var(--text)]/50 shadow-sm"
                          : "opacity-85 hover:opacity-100"
                      }`}
                    >
                      <span
                        className="h-6 w-1.5 shrink-0"
                        style={{ backgroundColor: theme.spineBg }}
                        aria-hidden="true"
                      />
                      <span className="truncate px-2 py-0.5 leading-tight">{band.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => toggleTool("bands")}
                  aria-label="Write and stick another band"
                  title="Write & stick another band"
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-[6px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-2 text-[10px] font-medium text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                >
                  + Stick
                </button>
              </div>
            )}

            {loadingBook ? (
              <div className="mt-8 space-y-3 rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
                Opening book from your private vault...
              </div>
            ) : pdfUrl && pdfMode === "canvas" ? (
              <div
                className={
                  isPdfCanvasSlides ? "mt-2.5 flex min-h-0 flex-1 flex-col" : "mt-5"
                }
              >
                <PdfCanvasViewer
                  fileUrl={pdfUrl}
                  initialPage={currentPage}
                  jumpTarget={pdfJumpTarget}
                  layoutMode={readingLayout}
                  onPageChange={handlePdfPageChange}
                />
              </div>
            ) : extractingPdfText ? (
              <div className="mt-8 space-y-3 rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
                Extracting readable text from PDF for highlighting...
              </div>
            ) : (
              <>
                {pdfUrl && pdfMode === "text" && pdfTextNotice && (
                  <div
                    role="status"
                    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--eyebrow)]/55 bg-[var(--surface)] p-3.5 text-xs shadow-sm"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-semibold text-[var(--text)]">
                        {pdfTextNotice === "legacy-font"
                          ? "Regional/non-Unicode PDF font detected"
                          : "Scanned image PDF detected"}
                      </p>
                      <p className="text-[var(--muted)]">
                        {pdfTextNotice === "legacy-font"
                          ? allowPdfOcr
                            ? "This PDF draws Gujarati/Hindi text using legacy custom font codes. Read the original language cleanly in Page View, or convert pages below using OCR."
                            : "This PDF draws Gujarati/Hindi text using legacy custom font codes. Read the original language cleanly in Page View."
                          : allowPdfOcr
                          ? "No selectable text found inside this PDF. Read visually in Page View, or run OCR below."
                          : "No selectable text found inside this PDF. Open Page View to read visually."}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {allowPdfOcr && (
                        <>
                          <select
                            aria-label="Select OCR language"
                            value={ocrLang}
                            onChange={(e) => setOcrLang(e.target.value)}
                            disabled={ocrRunning}
                            className="min-h-[34px] rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-medium text-[var(--text)]"
                          >
                            <option value="guj+eng">Gujarati + English</option>
                            <option value="hin+eng">Hindi + English</option>
                            <option value="mar+eng">Marathi + English</option>
                            <option value="san+eng">Sanskrit + English</option>
                            <option value="eng">English</option>
                          </select>

                          <button
                            type="button"
                            disabled={ocrRunning}
                            onClick={() => void handleRunPdfOcr()}
                            className="inline-flex min-h-[34px] items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
                          >
                            {ocrRunning
                              ? ocrProgressText || "Running OCR..."
                              : `Convert via OCR (${ocrPageStart}–${Math.min(pdfTotalPages, ocrPageStart + 9)})`}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleSwitchPdfMode("canvas")}
                        className="inline-flex min-h-[34px] items-center rounded-[8px] bg-[var(--accent)] px-3 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                      >
                        Open Page View
                      </button>
                    </div>
                  </div>
                )}

                <div
                onTouchStart={(e) => {
                  if (!isTextSlidesActive) return;
                  const t = e.changedTouches?.[0];
                  if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
                }}
                onTouchEnd={(e) => {
                  if (!isTextSlidesActive) return;
                  const start = touchStartRef.current;
                  const end = e.changedTouches?.[0];
                  touchStartRef.current = null;
                  if (!start || !end) return;
                  if (window.getSelection()?.toString().trim()) return;
                  const dx = end.clientX - start.x;
                  const dy = end.clientY - start.y;
                  if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                    if (dx < 0 && safeSlideIndex < totalSlides - 1) goToSlide(safeSlideIndex + 1);
                    else if (dx > 0 && safeSlideIndex > 0) goToSlide(safeSlideIndex - 1);
                  }
                }}
                className="mt-3.5 sm:mt-4 flex flex-1 flex-col justify-between overflow-x-clip"
              >
                <div
                  key={isTextSlidesActive ? `slide-${safeSlideIndex}` : "scroll-all"}
                  className={`space-y-3 sm:space-y-4 font-serif text-[15px] sm:text-[16px] leading-[1.68] sm:leading-[1.7] text-[var(--text)] ${
                    isTextSlidesActive
                      ? slideState.moved
                        ? slideState.dir === "next"
                          ? "page-slide-next"
                          : "page-slide-prev"
                        : ""
                      : ""
                  }`}
                >
                  {(isTextSlidesActive
                    ? currentSlide.items
                    : activeParagraphs.map((text, idx) => ({ index: idx, text }))
                  ).map(({ index: idx, text: para }, itemIdx, arr) => {
                    const isFirstChunk = itemIdx === 0 || arr[itemIdx - 1].index !== idx;
                    return (
                      <div
                        key={`${idx}-${itemIdx}`}
                        id={isFirstChunk ? `para-${idx}` : undefined}
                        className="relative scroll-mt-6"
                      >
                        <p
                          onMouseUp={() => handleTextSelection(idx)}
                          onTouchEnd={() => handleTextSelection(idx)}
                          className={effectiveHighlighterOn ? "cursor-text" : undefined}
                        >
                          {renderParagraphWithHighlights(para, idx, itemIdx)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {isTextSlidesActive && totalSlides > 1 && (
                  <div className="mt-auto flex shrink-0 justify-center pt-3 sm:pt-4 pb-1 sm:sticky sm:bottom-1 sm:z-30 sm:pointer-events-none">
                    <div
                      role="navigation"
                      aria-label="Slide navigation"
                      className="sm:pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs shadow-[var(--shadow-lift)] backdrop-blur-md"
                    >
                      <button
                        type="button"
                        disabled={safeSlideIndex <= 0}
                        onClick={() => goToSlide(safeSlideIndex - 1)}
                        aria-label="Previous slide"
                        className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-4 font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        <span>Back</span>
                      </button>

                      <span className="px-1.5 sm:px-2.5 font-mono text-[11px] sm:text-xs font-medium text-[var(--muted)] tabular-nums">
                        {safeSlideIndex + 1} / {totalSlides}
                      </span>

                      <button
                        type="button"
                        disabled={safeSlideIndex >= totalSlides - 1}
                        onClick={() => goToSlide(safeSlideIndex + 1)}
                        aria-label="Next slide"
                        className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 sm:px-4 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                    </div>
                  </div>
                )}
                </div>
              </>
            )}
          </div>
        </article>
      </div>

      {/* Floating Ink Highlight Toolbar */}
      {selectionState && (
        <div
          role="dialog"
          aria-label="Highlight selection"
          className={`fixed left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-2.5 sm:p-3 shadow-[var(--shadow-lift)] ${
            isTextSlidesActive && totalSlides > 1 ? "bottom-32 sm:bottom-20" : "bottom-[4.75rem] sm:bottom-5"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {allowHighlights && (
              <div className="flex items-center gap-1.5">
                {INK_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => addHighlight(opt.type, false)}
                    title={`Highlight as ${opt.label}`}
                    aria-label={`Highlight as ${opt.label}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] hover:bg-[var(--bg)]"
                  >
                    <span
                      className="h-5 w-5 rounded-full border border-black/15"
                      style={{ backgroundColor: opt.color }}
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDefineSelection}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--bg)]"
              >
                <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                <span>Define</span>
              </button>

              {allowHighlights && (
                <button
                  type="button"
                  onClick={() => setEditingNoteFor(selectionState.paragraphIndex)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--bg)]"
                >
                  <MessageSquarePlus className="h-4 w-4" strokeWidth={1.75} />
                  <span>Note</span>
                </button>
              )}

              {allowFlashcards && (
                <button
                  type="button"
                  onClick={() => addHighlight("idea", true)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
                >
                  <Layers className="h-4 w-4" strokeWidth={1.75} />
                  <span>Make flashcard</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectionState(null);
                  setEditingNoteFor(null);
                }}
                aria-label="Close highlight toolbar"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] text-[var(--muted)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {!allowHighlights && !workspacePrefs.studyHintDismissed && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[11px]">
              <span className="text-[var(--muted)]">
                {STUDY_MODE_COMING_SOON
                  ? "Highlights, margin notes & flashcards · Coming soon in Study Desk"
                  : "Want to save notes too?"}
              </span>
              <div className="flex items-center gap-2">
                {!STUDY_MODE_COMING_SOON && (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceMode("student");
                      showBriefToast("Study tools enabled — highlights, notes & flashcards ready");
                    }}
                    className="font-semibold text-[var(--accent)] hover:underline"
                  >
                    Turn on study tools
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissStudyHint()}
                  aria-label="Dismiss study hint"
                  className="rounded px-1 text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {allowHighlights && editingNoteFor !== null && (
            <div className="mt-2.5 flex gap-2 border-t border-[var(--border)] pt-2.5">
              <input
                type="text"
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a margin note..."
                className="flex-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addHighlight("idea", false)}
                className="min-h-[44px] rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)]"
              >
                Save
              </button>
            </div>
          )}
        </div>
      )}

      {/* Responsive Reader Tool Dock: anchored footer bar on mobile, fixed right vertical panel on sm+ */}
      <nav
        aria-label="Reader tools"
        className="sticky bottom-0 z-40 flex w-full shrink-0 items-center justify-around sm:justify-center gap-1 overflow-x-auto border-t border-[var(--border)] bg-[var(--surface)]/95 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:fixed sm:bottom-auto sm:left-auto sm:right-5 lg:right-8 sm:top-1/2 sm:w-auto sm:max-h-[calc(100dvh-2rem)] sm:-translate-y-1/2 sm:flex-col sm:overflow-y-auto sm:rounded-[16px] sm:border sm:p-1.5 sm:pb-1.5 sm:shadow-[var(--shadow-lift)]"
      >
        {!embedded && (
          <>
            <Link
              href="/library"
              aria-label="Back to library"
              title="Back to library"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </Link>
            <span className="mx-0.5 h-6 w-px shrink-0 bg-[var(--border)] sm:mx-0 sm:my-0.5 sm:h-px sm:w-6" aria-hidden="true" />
          </>
        )}

        {allowStickyBands && (
          <button
            type="button"
            onClick={() => toggleTool("bands")}
            aria-expanded={activeTool === "bands"}
            aria-label={`Sticky bands (${stickyBands.length})`}
            title={`Sticky bands (${stickyBands.length}) · Write & stick page flags`}
            className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
              activeTool === "bands"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            }`}
          >
            <Tag className="h-[18px] w-[18px]" strokeWidth={1.75} />
            {stickyBands.length > 0 && (
              <span
                className={`absolute -top-0.5 -right-0.5 inline-flex min-w-[1.1rem] items-center justify-center rounded-full px-1 py-0.5 font-mono text-[9px] font-semibold leading-none ${
                  activeTool === "bands"
                    ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                    : "bg-[var(--accent)] text-[var(--accent-fg)]"
                }`}
              >
                {stickyBands.length}
              </span>
            )}
          </button>
        )}

        {pdfUrl && (
          <button
            type="button"
            onClick={() => handleSwitchPdfMode(pdfMode === "canvas" ? "text" : "canvas")}
            aria-pressed={pdfMode === "canvas"}
            aria-label={
              pdfMode === "canvas"
                ? "Switch to extracted text view"
                : "Switch to PDF page view"
            }
            title={
              pdfMode === "canvas"
                ? "PDF Pages active · Switch to Text View"
                : "Text View active · Switch to PDF Pages"
            }
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
              pdfMode === "canvas"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            }`}
          >
            <FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleReadingLayout}
          aria-pressed={readingLayout === "slides"}
          aria-label={
            readingLayout === "slides"
              ? "Switch to continuous scroll"
              : "Switch to page slides"
          }
          title={
            readingLayout === "slides"
              ? "Page Slides active · Switch to Scroll"
              : "Continuous Scroll active · Switch to Slides"
          }
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
            readingLayout === "slides"
              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
              : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          {readingLayout === "slides" ? (
            <BookOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          ) : (
            <ScrollText className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )}
        </button>

        {allowHighlights && (
          <div className="flex shrink-0 flex-row sm:flex-col items-center gap-1 rounded-[12px] border border-[var(--border)]/70 bg-[var(--surface-2)]/70 p-1">
            <button
              type="button"
              onClick={handleHighlighterClick}
              aria-pressed={highlighterOn}
              aria-label={
                highlighterOn
                  ? `Turn off highlighter (${selectedColorLabel})`
                  : `Turn on highlighter (${selectedColorLabel})`
              }
              title={
                highlighterOn
                  ? `Highlighter ON (${selectedColorLabel}) · Click to turn off`
                  : `Highlighter OFF · Click to turn on (${selectedColorLabel})`
              }
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] transition-colors ${
                highlighterOn
                  ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm"
                  : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              }`}
            >
              <Highlighter className="h-[17px] w-[17px]" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => {
                closeToolPanel();
                setColorPickerOpen((v) => !v);
              }}
              aria-expanded={colorPickerOpen}
              aria-label={`Highlight color: ${selectedColorLabel}. Click to show all colors`}
              title={`Color: ${selectedColorLabel} · Choose from palette`}
              className={`inline-flex h-8 w-8 sm:h-7 sm:w-9 shrink-0 items-center justify-center rounded-[7px] transition-colors ${
                colorPickerOpen ? "bg-[var(--surface)] ring-1 ring-[var(--accent)]" : "hover:bg-[var(--surface)]"
              }`}
            >
              <span
                className="h-4 w-5 rounded-[4px] border border-black/25 shadow-sm ring-1 ring-[var(--border)]"
                style={{ backgroundColor: selectedColorHex }}
                aria-hidden="true"
              />
            </button>
          </div>
        )}

        {showContentsRail && (
          <button
            type="button"
            onClick={() => toggleTool("toc")}
            aria-expanded={activeTool === "toc"}
            aria-label="Table of contents"
            title="Table of contents"
            className={`lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
              activeTool === "toc"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            }`}
          >
            <List className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        )}

        <button
          type="button"
          onClick={() => toggleTool("search")}
          aria-expanded={activeTool === "search"}
          aria-label="Search in book"
          title="Search in book"
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
            activeTool === "search"
              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
              : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={handleSpeechDockClick}
          aria-expanded={activeTool === "speech"}
          aria-pressed={speechStatus !== "idle"}
          aria-label={
            speechStatus === "playing"
              ? "Read aloud controls (playing)"
              : speechStatus === "paused"
                ? "Read aloud controls (paused)"
                : "Read aloud"
          }
          title={
            speechStatus === "playing"
              ? `Read Aloud (${formatSpeechRate(speechRate)}) · Open controls`
              : speechStatus === "paused"
                ? "Read Aloud paused · Open controls"
                : "Read aloud with speed & playback controls"
          }
          className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
            activeTool === "speech" || speechStatus !== "idle"
              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
              : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          <Volume2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
          {speechStatus !== "idle" && (
            <span
              aria-hidden="true"
              className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--surface)] ${
                speechStatus === "playing" ? "bg-[#4ADE80] animate-pulse" : "bg-[#FBBF24]"
              }`}
            />
          )}
        </button>

        {allowHighlights && (
          <>
            <span className="mx-0.5 h-6 w-px shrink-0 bg-[var(--border)] sm:mx-0 sm:my-0.5 sm:h-px sm:w-6" aria-hidden="true" />

            <button
              type="button"
              onClick={() => toggleTool("notes")}
              aria-expanded={activeTool === "notes"}
              aria-label={`Margin notes (${highlights.length})`}
              title={`Margin notes (${highlights.length})`}
              className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
                activeTool === "notes"
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              }`}
            >
              <StickyNote className="h-[18px] w-[18px]" strokeWidth={1.75} />
              {highlights.length > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 inline-flex min-w-[1.1rem] items-center justify-center rounded-full px-1 py-0.5 font-mono text-[9px] font-semibold leading-none ${
                    activeTool === "notes"
                      ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                      : "bg-[var(--accent)] text-[var(--accent-fg)]"
                  }`}
                >
                  {highlights.length}
                </span>
              )}
            </button>
          </>
        )}
      </nav>

      {/* Paint / WordPad Style Highlight Color Swatch Palette */}
      {allowHighlights && colorPickerOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setColorPickerOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Highlight color palette"
            className="fixed inset-x-3 bottom-16 z-50 mx-auto w-auto max-w-[260px] rounded-[12px] border border-[var(--border)] bg-[var(--surface)]/95 p-3 shadow-[var(--shadow-lift)] backdrop-blur-md dialog-enter sm:inset-x-auto sm:bottom-auto sm:right-20 lg:right-24 sm:top-1/2 sm:w-[236px] sm:-translate-y-1/2"
          >
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-semibold uppercase tracking-wider text-[var(--muted)]">
                Highlight Colors
              </span>
              <span className="font-medium text-[var(--text)] truncate max-w-[96px]">
                {selectedColorLabel}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Color swatches">
              {PALETTE_COLORS.map((swatch) => {
                const isSelected = selectedColorHex.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => handlePickColor(swatch.hex, swatch.ink, swatch.label, true)}
                    aria-pressed={isSelected}
                    aria-label={swatch.label}
                    title={swatch.label}
                    className={`h-7 w-7 rounded-[5px] border transition-transform hover:scale-110 ${
                      isSelected
                        ? "border-[var(--text)] ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]"
                        : "border-black/25"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[var(--text)] hover:text-[var(--accent)]">
                <input
                  type="color"
                  value={selectedColorHex}
                  onChange={(e) => handlePickColor(e.target.value, selectedInk, "Custom", false)}
                  onBlur={() => setColorPickerOpen(false)}
                  aria-label="Custom highlight color"
                  className="h-6 w-7 cursor-pointer rounded-[4px] border border-[var(--border)] bg-transparent p-0"
                />
                <span>More Colors…</span>
              </label>
              <span className="font-mono text-[10px] uppercase text-[var(--muted)]">
                {selectedColorHex}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Floating Mini Read Aloud Controller when panel is closed during playback */}
      {speechStatus !== "idle" && activeTool !== "speech" && (
        <div
          role="region"
          aria-label="Read aloud mini controls"
          className="fixed top-[4.5rem] right-3 sm:right-20 lg:right-24 z-40 flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-[var(--shadow-lift)] backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => toggleTool("speech")}
            title="Open Read Aloud speed & voice settings"
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                speechStatus === "playing" ? "bg-[var(--accent-emerald)] animate-pulse" : "bg-[#D97706]"
              }`}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">{formatSpeechRate(speechRate)}</span>
            <span className="hidden xs:inline text-[var(--muted)]">
              {speechStatus === "paused" ? "Paused" : `${speechChunkIndex + 1}/${Math.max(1, speechChunks.length)}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => (speechStatus === "playing" ? pauseSpeech() : resumeSpeech())}
            aria-label={speechStatus === "playing" ? "Pause reading aloud" : "Resume reading aloud"}
            title={speechStatus === "playing" ? "Pause" : "Resume"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            {speechStatus === "playing" ? (
              <Pause className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[0.5px]" strokeWidth={2} />
            )}
          </button>

          <button
            type="button"
            onClick={stopSpeech}
            aria-label="Stop reading aloud"
            title="Stop"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger-text)]"
          >
            <Square className="h-3 w-3 fill-current" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Anchored Reader Tool Popover */}
      {activeTool &&
        (activeTool !== "bands" || allowStickyBands) &&
        (activeTool !== "notes" || allowHighlights) && (
        <aside
          aria-label={
            activeTool === "toc"
              ? "Table of contents"
              : activeTool === "search"
              ? "Search in book"
              : activeTool === "speech"
              ? "Read aloud controls"
              : activeTool === "bands"
              ? "Sticky bands"
              : "Margin notes"
          }
          className="fixed inset-x-3 bottom-16 z-50 max-h-[min(68dvh,32rem)] overflow-y-auto rounded-[16px] border border-[var(--border)] bg-[var(--surface)]/95 p-4 shadow-[var(--shadow-lift)] backdrop-blur-md dialog-enter sm:inset-x-auto sm:bottom-auto sm:right-20 lg:right-24 sm:top-1/2 sm:w-[22rem] sm:max-h-[min(78dvh,36rem)] sm:-translate-y-1/2"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
            <h3 className="font-serif text-base font-semibold text-[var(--text)]">
              {activeTool === "toc"
                ? "Contents"
                : activeTool === "search"
                ? "Search in Book"
                : activeTool === "speech"
                ? "Read Aloud"
                : activeTool === "bands"
                ? `Sticky Bands (${stickyBands.length})`
                : `Margin Notes (${highlights.length})`}
            </h3>
            <button
              type="button"
              onClick={closeToolPanel}
              aria-label="Close panel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          {showContentsRail && activeTool === "toc" && renderTocList(closeToolPanel)}

          {activeTool === "bands" && (
            <div className="space-y-3.5">
              {/* Write & Stick Composer */}
              <div className="space-y-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Write on Sticky Band
                  </span>
                  <span className="font-mono text-[10px] text-[var(--muted)]">
                    {getCurrentSpotSnapshot().label}
                  </span>
                </div>

                {/* Live Writable Band Preview */}
                <div
                  style={{
                    backgroundColor: STICKY_BAND_THEMES[bandDraftColor].tabBg,
                    borderColor: STICKY_BAND_THEMES[bandDraftColor].border,
                  }}
                  className="flex items-center overflow-hidden rounded-[8px] border shadow-sm"
                >
                  <span
                    className="h-10 w-2.5 shrink-0"
                    style={{ backgroundColor: STICKY_BAND_THEMES[bandDraftColor].spineBg }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    maxLength={38}
                    autoFocus
                    value={bandDraftLabel}
                    onChange={(e) => setBandDraftLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddStickyBand();
                      }
                    }}
                    placeholder={`Label (or "${getCurrentSpotSnapshot().label}")...`}
                    aria-label="Sticky band text"
                    style={{ color: STICKY_BAND_THEMES[bandDraftColor].textColor }}
                    className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs font-semibold placeholder:opacity-55 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Band color">
                    {STICKY_BAND_COLOR_ORDER.map((c) => {
                      const theme = STICKY_BAND_THEMES[c];
                      const selected = bandDraftColor === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setBandDraftColor(c)}
                          aria-label={`Band color ${theme.label}`}
                          title={theme.label}
                          style={{
                            backgroundColor: theme.tabBg,
                            borderColor: theme.spineBg,
                          }}
                          className={`h-6 w-6 rounded-full border-2 transition-transform ${
                            selected ? "scale-110 ring-2 ring-[var(--accent)]" : "opacity-80 hover:opacity-100"
                          }`}
                        />
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddStickyBand}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                  >
                    <Tag className="h-3.5 w-3.5" strokeWidth={1.9} />
                    <span>Stick to Page</span>
                  </button>
                </div>
              </div>

              {/* Stuck Bands List */}
              {stickyBands.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 text-xs text-[var(--muted)]">
                  Write a short reminder above and stick it onto any slide, page, or chapter for instant jumping.
                </p>
              ) : (
                <ul className="space-y-2">
                  {stickyBands.map((band) => {
                    const theme = STICKY_BAND_THEMES[band.color];
                    const activeHere = isBandOnCurrentPage(band);
                    const isEditing = editingBandId === band.id;
                    return (
                      <li
                        key={band.id}
                        className={`rounded-[10px] border bg-[var(--surface-2)] p-2.5 transition-colors ${
                          activeHere
                            ? "border-[var(--accent)] shadow-sm"
                            : "border-[var(--border)]"
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              maxLength={38}
                              autoFocus
                              value={editingBandLabel}
                              onChange={(e) => setEditingBandLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleUpdateStickyBand(band.id, { label: editingBandLabel });
                                }
                              }}
                              aria-label="Edit sticky band label"
                              className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1">
                                {STICKY_BAND_COLOR_ORDER.map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => handleUpdateStickyBand(band.id, { color: c })}
                                    aria-label={`Change color to ${STICKY_BAND_THEMES[c].label}`}
                                    style={{
                                      backgroundColor: STICKY_BAND_THEMES[c].tabBg,
                                      borderColor: STICKY_BAND_THEMES[c].spineBg,
                                    }}
                                    className={`h-5 w-5 rounded-full border ${
                                      band.color === c ? "ring-2 ring-[var(--accent)]" : ""
                                    }`}
                                  />
                                ))}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingBandId(null)}
                                  className="rounded-[6px] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-[var(--surface)]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateStickyBand(band.id, { label: editingBandLabel })
                                  }
                                  className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-[var(--accent-fg)]"
                                >
                                  <Check className="h-3 w-3" />
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                jumpToSpot(
                                  band.paragraphIndex,
                                  band.pageNumber,
                                  `Jumped to "${band.label}"`
                                )
                              }
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span
                                style={{
                                  backgroundColor: theme.tabBg,
                                  color: theme.textColor,
                                  borderColor: theme.border,
                                }}
                                className="inline-flex max-w-[11rem] shrink-0 items-center overflow-hidden rounded-[6px] border text-xs font-semibold"
                              >
                                <span
                                  className="h-6 w-1.5 shrink-0"
                                  style={{ backgroundColor: theme.spineBg }}
                                  aria-hidden="true"
                                />
                                <span className="truncate px-2 py-0.5">{band.label}</span>
                              </span>
                              <span className="truncate font-mono text-[10px] text-[var(--muted)]">
                                {band.pageNumber
                                  ? `p.${band.pageNumber}`
                                  : isTextSlidesActive
                                    ? `Slide ${findSlideIndexForParagraph(band.paragraphIndex, slides) + 1}`
                                    : getChapterTitleForParagraph(band.paragraphIndex) ?? `§${band.paragraphIndex + 1}`}
                              </span>
                            </button>

                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBandId(band.id);
                                  setEditingBandLabel(band.label);
                                }}
                                aria-label={`Edit "${band.label}" band`}
                                title="Edit band"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveStickyBand(band.id)}
                                aria-label={`Peel off "${band.label}" band`}
                                title="Peel off band"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTool === "search" && (
            <div className="space-y-3">
              {pdfUrl && pdfMode === "canvas" ? (
                <div className="rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs text-[var(--muted)]">
                  <p>Text search works on extracted paragraphs &amp; highlights.</p>
                  <button
                    type="button"
                    onClick={() => {
                      handleSwitchPdfMode("text");
                    }}
                    className="mt-2.5 inline-flex min-h-[36px] items-center rounded-[8px] bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    Switch to Text &amp; Highlights
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] pl-3 pr-1.5 py-1 focus-within:ring-2 focus-within:ring-[var(--accent)]">
                    <input
                      type="text"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => handleSearchQueryChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          stepSearchMatch(e.shiftKey ? -1 : 1);
                        }
                      }}
                      placeholder="Find in book..."
                      aria-label="Search in book"
                      className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                    />
                    {searchQuery.trim() && (
                      <span className="shrink-0 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                        {searchOccurrences.length > 0
                          ? `${safeActiveMatchIndex + 1}/${searchOccurrences.length}`
                          : "0/0"}
                      </span>
                    )}
                    <div className="flex shrink-0 items-center gap-0.5 border-l border-[var(--border)] pl-1">
                      <button
                        type="button"
                        disabled={searchOccurrences.length === 0}
                        onClick={() => stepSearchMatch(-1)}
                        aria-label="Previous occurrence"
                        title="Previous match (Shift+Enter)"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--accent)] disabled:opacity-35"
                      >
                        <ChevronUp className="h-4 w-4" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        disabled={searchOccurrences.length === 0}
                        onClick={() => stepSearchMatch(1)}
                        aria-label="Next occurrence"
                        title="Next match (Enter)"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--accent)] disabled:opacity-35"
                      >
                        <ChevronDown className="h-4 w-4" strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                  {searchQuery.trim() && searchOccurrences.length === 0 ? (
                    <p className="text-xs text-[var(--muted)]">
                      No matching text found in this book.
                    </p>
                  ) : searchQuery.trim() && isTextSlidesActive && activeOccurrence ? (
                    <p className="font-mono text-[11px] text-[var(--muted)]">
                      Match {safeActiveMatchIndex + 1} of {searchOccurrences.length} · Slide{" "}
                      {activeOccurrence.slideIndex + 1}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          )}

          {activeTool === "speech" && (
            <div className="space-y-3.5">
              {pdfUrl && pdfMode === "canvas" ? (
                <div className="rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs text-[var(--muted)] space-y-2.5">
                  <p>Read Aloud reads extracted text on the page. Switch to Text View to listen cleanly.</p>
                  <button
                    type="button"
                    onClick={() => void handleSwitchPdfMode("text")}
                    className="inline-flex min-h-[36px] items-center rounded-[8px] bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    Switch to Text View
                  </button>
                </div>
              ) : (
                <>
                  {/* Status + Sentence Snippet */}
                  <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[var(--text)]">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            speechStatus === "playing"
                              ? "bg-[var(--accent-emerald)] animate-pulse"
                              : speechStatus === "paused"
                                ? "bg-[#D97706]"
                                : "bg-[var(--muted)]/50"
                          }`}
                        />
                        {speechStatus === "playing"
                          ? "Speaking"
                          : speechStatus === "paused"
                            ? "Paused"
                            : "Ready"}
                      </span>
                      <span className="font-mono text-[var(--muted)] tabular-nums">
                        {speechChunks.length > 0
                          ? `Sentence ${speechChunkIndex + 1} / ${speechChunks.length}`
                          : isTextSlidesActive
                            ? `Slide ${safeSlideIndex + 1} / ${totalSlides}`
                            : "Scroll reading"}
                      </span>
                    </div>

                    {speechChunks.length > 0 && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                          style={{
                            width: `${Math.round(((speechChunkIndex + 1) / speechChunks.length) * 100)}%`,
                          }}
                        />
                      </div>
                    )}

                    <p className="line-clamp-2 font-serif text-xs italic leading-relaxed text-[var(--muted)]">
                      {speechChunks[speechChunkIndex]?.text
                        ? `“${speechChunks[speechChunkIndex].text}”`
                        : "Press Read This Page to start listening from your current spot."}
                    </p>
                  </div>

                  {/* Playback Transport */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepSpeechChunk(-1)}
                      disabled={speechStatus === "idle" || speechChunkIndex <= 0}
                      aria-label="Previous sentence"
                      title="Previous sentence"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                    >
                      <SkipBack className="h-4 w-4" strokeWidth={1.85} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (speechStatus === "playing") {
                          pauseSpeech();
                        } else if (speechStatus === "paused") {
                          resumeSpeech();
                        } else {
                          startSpeech();
                        }
                      }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      {speechStatus === "playing" ? (
                        <>
                          <Pause className="h-4 w-4" strokeWidth={2} />
                          <span>Pause</span>
                        </>
                      ) : speechStatus === "paused" ? (
                        <>
                          <Play className="h-4 w-4" strokeWidth={2} />
                          <span>Resume</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" strokeWidth={2} />
                          <span>Read This Page</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={stopSpeech}
                      disabled={speechStatus === "idle"}
                      aria-label="Stop reading aloud"
                      title="Stop"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)] disabled:opacity-40"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.85} />
                    </button>

                    <button
                      type="button"
                      onClick={() => stepSpeechChunk(1)}
                      disabled={
                        speechStatus === "idle" || speechChunkIndex >= speechChunks.length - 1
                      }
                      aria-label="Next sentence"
                      title="Next sentence"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                    >
                      <SkipForward className="h-4 w-4" strokeWidth={1.85} />
                    </button>
                  </div>

                  {/* Speed Controls */}
                  <div className="space-y-2 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Reading Speed
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateSpeechRate(speechRate - 0.1)}
                          disabled={speechRate <= 0.5}
                          aria-label="Decrease reading speed"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                        >
                          −
                        </button>
                        <span className="min-w-[3.1rem] text-center font-mono text-xs font-semibold text-[var(--text)] tabular-nums">
                          {formatSpeechRate(speechRate)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateSpeechRate(speechRate + 0.1)}
                          disabled={speechRate >= 2}
                          aria-label="Increase reading speed"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <input
                      type="range"
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={speechRate}
                      onChange={(e) => updateSpeechRate(Number(e.target.value))}
                      aria-label="Reading speed slider"
                      className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
                    />

                    <div className="grid grid-cols-5 gap-1">
                      {SPEECH_SPEED_PRESETS.map((preset) => {
                        const activePreset = Math.abs(speechRate - preset) < 0.03;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => updateSpeechRate(preset)}
                            className={`rounded-[7px] border py-1 font-mono text-[11px] font-semibold transition-colors ${
                              activePreset
                                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                                : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                            }`}
                          >
                            {preset}×
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Auto-turn & Voice */}
                  <div className="space-y-2.5 text-xs">
                    {isTextSlidesActive && (
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2">
                        <span className="font-medium text-[var(--text)]">
                          Auto-turn to next slide
                        </span>
                        <input
                          type="checkbox"
                          checked={speechAutoTurn}
                          onChange={toggleSpeechAutoTurn}
                          className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
                        />
                      </label>
                    )}

                    {speechVoices.length > 0 && (
                      <label className="block space-y-1">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                          Voice
                        </span>
                        <select
                          value={speechVoiceURI}
                          onChange={(e) => updateSpeechVoice(e.target.value)}
                          aria-label="Select reading voice"
                          className="min-h-[36px] w-full rounded-[9px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        >
                          <option value="">Default system voice</option>
                          {speechVoices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTool === "notes" && (
            <div className="space-y-3">
              {highlights.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs text-[var(--muted)]">
                  Turn on the Highlighter tool or select any sentence on the page to leave an ink highlight or margin note.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {highlights.map((hl) => (
                    <li
                      key={hl.id}
                      className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-3 shadow-[var(--shadow-paper)]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium capitalize text-[var(--muted)]">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{
                              backgroundColor:
                                hl.colorHex ??
                                INK_OPTIONS.find((o) => o.type === hl.ink)?.color ??
                                "#F2C14E",
                            }}
                          />
                          {hl.ink}
                        </span>
                        <div className="flex items-center gap-2">
                          {hl.isFlashcard && (
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--accent)]">
                              <Layers className="h-3 w-3" strokeWidth={1.75} />
                              Card
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setPendingDeleteHighlight(hl)}
                            aria-label="Remove highlight"
                            title="Remove highlight"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--danger-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>

                      <p className="mt-1.5 font-serif text-sm italic text-[var(--text)]">
                        &ldquo;{hl.text}&rdquo;
                      </p>

                      {hl.note && (
                        <p className="mt-2 border-t border-[var(--border)] pt-2 text-xs text-[var(--muted)]">
                          {hl.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      )}

      {vocabDef && (
        <div
          role="dialog"
          aria-label="Word meaning"
          className="fixed bottom-28 sm:bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-lift)]"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg font-semibold text-[var(--text)]">
              {vocabDef.word}
            </h3>
            <button
              type="button"
              onClick={() => setVocabDef(null)}
              className="text-xs text-[var(--muted)]"
            >
              Close
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
            {vocabDef.meaning}
          </p>
          <button
            type="button"
            onClick={() => {
              showBriefToast(`Saved "${vocabDef.word}" to Vocabulary`);
              setVocabDef(null);
            }}
            className="mt-3 inline-flex min-h-[36px] items-center rounded-[8px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
          >
            Save to Vocabulary
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteHighlight)}
        title="Remove highlight?"
        description={
          pendingDeleteHighlight
            ? `Delete this highlight ("${pendingDeleteHighlight.text.slice(0, 60)}${
                pendingDeleteHighlight.text.length > 60 ? "..." : ""
              }") from your margin notes?`
            : ""
        }
        confirmLabel="Remove"
        onCancel={() => setPendingDeleteHighlight(null)}
        onConfirm={() => {
          if (pendingDeleteHighlight) {
            removeHighlight(pendingDeleteHighlight.id);
          }
          setPendingDeleteHighlight(null);
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed top-16 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-center text-xs font-medium text-[var(--text)] shadow-[var(--shadow-lift)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
