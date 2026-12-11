"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Highlighter,
  Layers,
  List,
  MessageSquarePlus,
  ScrollText,
  Search,
  StickyNote,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PdfCanvasViewer } from "@/components/reader/PdfCanvasViewer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, refreshSession } from "@/lib/api";
import type { ParsedChapter } from "@/lib/epubParser";
import {
  extractPdfParagraphs,
  getBookHighlights,
  loadLocalBookContent,
  runPdfOcrPages,
  saveBookHighlights,
  updateBookReadingProgress,
} from "@/lib/localBookStore";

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

const DEFAULT_SLIDE_BUDGET: SlideLayoutBudget = {
  targetLines: 26,
  charsPerLine: 94,
};

const PARA_GAP_LINES = 0.6;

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

    // Current slide is already nearly full (>= 86%) and next paragraph fits on its own slide
    if (buffer.length > 0 && usedLines >= targetLines * 0.86 && paraLines <= targetLines) {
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

export function ReaderWorkspace({
  bookId,
  title: initialTitle,
  author: initialAuthor,
  paragraphs: initialParagraphs,
  initialHighlights,
  embedded = false,
}: ReaderWorkspaceProps) {
  const [activeTool, setActiveTool] = useState<
    "toc" | "search" | "notes" | null
  >(null);
  const [highlighterOn, setHighlighterOn] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [selectedInk, setSelectedInk] = useState<InkType>("idea");
  const [selectedColorHex, setSelectedColorHex] = useState("#FDE047");
  const [selectedColorLabel, setSelectedColorLabel] = useState("Yellow");
  const [bookmarked, setBookmarked] = useState(true);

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

  useEffect(() => {
    const el = readingArticleRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const scrollRoot = embedded
        ? (el.closest("[data-reader-scroll-root]") as HTMLElement | null)
        : null;
      const viewportH =
        scrollRoot && scrollRoot.clientHeight > 0 ? scrollRoot.clientHeight : window.innerHeight;
      const hPad = el.clientWidth >= 640 ? 64 : 32;
      const availWidth = Math.max(260, Math.min(el.clientWidth - hPad, 622));
      const nextCharsPerLine = Math.max(42, Math.round(availWidth / 6.55));
      const nextTargetLines = Math.max(12, Math.floor((viewportH - 142) / 27.2));

      setSlideBudget((prev) =>
        Math.abs(prev.targetLines - nextTargetLines) >= 2 ||
        Math.abs(prev.charsPerLine - nextCharsPerLine) >= 4
          ? { targetLines: nextTargetLines, charsPerLine: nextCharsPerLine }
          : prev
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [embedded]);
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
  const [speaking, setSpeaking] = useState(false);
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
        setDisplayTitle(localContent.title);
        setDisplayAuthor(localContent.author);
        setBookFormat(localContent.format);
        setChapters(localContent.chapters);
        setHighlights(localContent.highlights);
        if (localContent.pdfObjectUrl) {
          objectUrlToRevoke = localContent.pdfObjectUrl;
          setPdfUrl(localContent.pdfObjectUrl);
          setPdfMode("canvas");
          if (localContent.currentPage) setCurrentPage(localContent.currentPage);
        } else {
          setPdfUrl(null);
          setActiveParagraphs(localContent.paragraphs);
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
            bookmarks?: { pageNumber: number }[];
          }>(`/api/reader/${bookId}/state`),
        ]);
        if (!active) return;
        setBookFormat("pdf");
        setPdfUrl(downloadUrl);
        setPdfMode("canvas");
        if (state.progress) {
          setCurrentPage(state.progress.currentPage);
        }
        if (state.bookmarks) {
          const page = state.progress?.currentPage ?? 1;
          setBookmarked(state.bookmarks.some((b) => b.pageNumber === page));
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
      const pct = Math.round((page / Math.max(1, totalPages)) * 100);
      updateBookReadingProgress(bookId, pct, page, totalPages);
      if (!bookId.startsWith("demo-") && !bookId.startsWith("local-")) {
        apiFetch(`/api/reader/${bookId}/progress`, {
          method: "PUT",
          body: JSON.stringify({ currentPage: page, totalPages }),
        }).catch(() => {});
      }
    },
    [bookId]
  );

  async function handleSwitchPdfMode(nextMode: "canvas" | "text") {
    setPdfMode(nextMode);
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
      setActiveParagraphs(result.paragraphs);
      setChapters(result.chapters);
      setPdfTotalPages(result.numPages);
      setOcrCompletedForUrl(pdfUrl);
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
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function toggleTool(tool: "toc" | "search" | "notes") {
    setColorPickerOpen(false);
    setActiveTool((t) => (t === tool ? null : tool));
  }

  function showBriefToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  useEffect(() => {
    if (!activeTool && !colorPickerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveTool(null);
        setColorPickerOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTool, colorPickerOpen]);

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
        meaning: "Saved to your vocabulary list for flashcard review.",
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

    if (highlighterOn) {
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

  const slides = useMemo(
    () => paginateParagraphs(activeParagraphs, slideBudget, chapterStartIndices),
    [activeParagraphs, slideBudget, chapterStartIndices]
  );
  const totalSlides = slides.length;
  const safeSlideIndex = Math.min(Math.max(0, slideState.index), Math.max(0, totalSlides - 1));
  const currentSlide = slides[safeSlideIndex] ?? slides[0];
  const isSlidesViewport = readingLayout === "slides";
  const isPdfCanvasSlides = Boolean(pdfUrl && pdfMode === "canvas" && readingLayout === "slides");
  const isTextSlidesActive = (!pdfUrl || pdfMode === "text") && readingLayout === "slides";
  const showContentsRail = bookFormat === "epub" || bookId.startsWith("demo-");

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.min(Math.max(0, nextIndex), Math.max(0, totalSlides - 1));
      setSlideState({
        index: clamped,
        dir: clamped >= safeSlideIndex ? "next" : "prev",
        moved: true,
      });
      setSelectionState(null);
      const pct = Math.round(((clamped + 1) / Math.max(1, totalSlides)) * 100);
      updateBookReadingProgress(bookId, pct, clamped + 1, totalSlides);
    },
    [bookId, safeSlideIndex, totalSlides]
  );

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

  function toggleSpeech() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showBriefToast("Text-to-speech is not supported in this browser.");
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const textToRead = isTextSlidesActive
      ? currentSlide.items.map((item) => item.text).join(" ")
      : activeParagraphs.join(" ");
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  }

  const matchingIndices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set<number>();
    const set = new Set<number>();
    activeParagraphs.forEach((p, idx) => {
      if (p.toLowerCase().includes(q)) set.add(idx);
    });
    return set;
  }, [activeParagraphs, searchQuery]);

  const matchingSlideNumbers = useMemo(() => {
    if (matchingIndices.size === 0) return [];
    const list: number[] = [];
    for (const s of slides) {
      if (s.items.some((item) => matchingIndices.has(item.index))) {
        list.push(s.index + 1);
      }
    }
    return list;
  }, [slides, matchingIndices]);

  const activeChapterIndex = useMemo(() => {
    if (chapters.length === 0) return -1;
    const refPara = isTextSlidesActive
      ? (currentSlide?.items[currentSlide.items.length - 1]?.index ?? 0)
      : 0;
    let current = 0;
    for (let i = 0; i < chapters.length; i++) {
      if (chapters[i].paragraphIndex <= refPara) current = i;
    }
    return current;
  }, [chapters, isTextSlidesActive, currentSlide]);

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
    keyPrefix: string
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
      out.push(
        <mark
          key={`${keyPrefix}-sq-${matchIdx++}`}
          className="rounded-[3px] bg-[var(--accent)]/45 px-0.5 font-semibold text-[var(--text)] ring-1 ring-[var(--accent)]"
        >
          {segment.slice(hit, hit + q.length)}
        </mark>
      );
      pos = hit + q.length;
    }

    return out.length === 1 ? out[0] : <Fragment key={keyPrefix}>{out}</Fragment>;
  }

  function renderParagraphWithHighlights(text: string, idx: number) {
    const trimmedSearch = searchQuery.trim();
    const pHighlights = highlights.filter((h) => h.paragraphIndex === idx);
    if (pHighlights.length === 0) {
      return renderTextWithSearch(text, trimmedSearch, `p${idx}`);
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
        return renderTextWithSearch(text, trimmedSearch, `p${idx}`);
      }
      const first = pHighlights[0];
      return (
        <mark
          className={`ink-mark ${first.colorHex ? "" : `ink-${first.ink}`} text-inherit`}
          style={getMarkStyle(first)}
        >
          {renderTextWithSearch(text, trimmedSearch, `p${idx}-m0`)}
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
          renderTextWithSearch(text.slice(cursor, r.start), trimmedSearch, `p${idx}-g${cursor}`)
        );
      }
      parts.push(
        <mark
          key={r.hl.id}
          className={`ink-mark ${r.hl.colorHex ? "" : `ink-${r.hl.ink}`} text-inherit`}
          style={getMarkStyle(r.hl)}
        >
          {renderTextWithSearch(text.slice(r.start, r.end), trimmedSearch, `p${idx}-${r.hl.id}`)}
        </mark>
      );
      cursor = r.end;
    }

    if (cursor < text.length) {
      parts.push(renderTextWithSearch(text.slice(cursor), trimmedSearch, `p${idx}-t${cursor}`));
    }

    return <>{parts}</>;
  }

  return (
    <div
      className={
        isSlidesViewport
          ? embedded
            ? "flex h-full min-h-0 flex-col overflow-hidden"
            : "flex h-dvh min-h-0 flex-col overflow-hidden"
          : embedded
            ? "flex min-h-full flex-col"
            : "flex min-h-dvh flex-col"
      }
    >
      {/* Main Study Desk Workspace */}
      <div className="flex min-h-0 w-full flex-1 pr-20 sm:pr-24">
        {/* Left Table of Contents Rail (Shown for Books Only) */}
        {showContentsRail && (
          <aside
            aria-label="Table of contents"
            className={`hidden lg:flex min-h-0 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]/30 ${
              embedded ? "w-56 xl:w-64" : "w-64 xl:w-72"
            }`}
          >
            <div
              className={
                isSlidesViewport
                  ? `flex h-full min-h-0 flex-col overflow-y-auto ${embedded ? "px-4 py-4" : "px-5 py-6"}`
                  : `sticky top-0 flex flex-col overflow-y-auto ${
                      embedded ? "max-h-[calc(100dvh-5.75rem)] px-4 py-5" : "max-h-dvh px-5 py-7"
                    }`
              }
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
          className={`relative mx-auto flex w-full min-h-0 min-w-0 flex-1 flex-col ${
            isPdfCanvasSlides
              ? "overflow-hidden px-4 py-3 sm:px-8 sm:py-4"
              : isTextSlidesActive
                ? "overflow-y-auto px-4 py-4 sm:px-8 sm:py-5"
                : "px-4 py-5 sm:px-8 sm:py-6"
          }`}
        >
          <div
            className="mx-auto flex w-full min-h-0 flex-1 flex-col"
            style={{ maxWidth: pdfUrl && pdfMode === "canvas" ? "100%" : "74ch" }}
          >
            <div
              className={`flex shrink-0 justify-between gap-4 ${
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
                <div>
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
                  <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[var(--text)]">
                    {displayTitle}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">{displayAuthor}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setBookmarked((b) => !b);
                  showBriefToast(bookmarked ? "Bookmark removed" : "Page bookmarked");
                }}
                aria-label={bookmarked ? "Remove bookmark" : "Bookmark this page"}
                aria-pressed={bookmarked}
                title={bookmarked ? "Remove bookmark" : "Bookmark this page"}
                className={`inline-flex shrink-0 items-center justify-center rounded-[10px] hover:bg-[var(--surface-2)] ${
                  (isTextSlidesActive && safeSlideIndex > 0) || isPdfCanvasSlides
                    ? "h-8 w-8"
                    : "h-10 w-10"
                }`}
              >
                <Bookmark
                  className={`${
                    (isTextSlidesActive && safeSlideIndex > 0) || isPdfCanvasSlides
                      ? "h-5 w-5"
                      : "h-6 w-6"
                  } ${
                    bookmarked
                      ? "fill-[var(--accent)] text-[var(--accent)]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                  strokeWidth={1.75}
                />
              </button>
            </div>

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
                          ? "This PDF draws Gujarati/Hindi text using legacy custom font codes. Read the original language cleanly in Page View, or convert pages below using OCR."
                          : "No selectable text found inside this PDF. Read visually in Page View, or run OCR below."}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                className="mt-4 flex flex-1 flex-col justify-between overflow-x-clip"
              >
                <div
                  key={isTextSlidesActive ? `slide-${safeSlideIndex}` : "scroll-all"}
                  className={`space-y-4 font-serif text-[var(--text)] ${
                    isTextSlidesActive
                      ? slideState.moved
                        ? slideState.dir === "next"
                          ? "page-slide-next"
                          : "page-slide-prev"
                        : ""
                      : ""
                  }`}
                  style={{ fontSize: "16px", lineHeight: 1.7 }}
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
                        className="relative scroll-mt-20"
                      >
                        <p
                          onMouseUp={() => handleTextSelection(idx)}
                          onTouchEnd={() => handleTextSelection(idx)}
                          className={highlighterOn ? "cursor-text" : undefined}
                        >
                          {renderParagraphWithHighlights(para, idx)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {isTextSlidesActive && totalSlides > 1 && (
                  <div className="pointer-events-none sticky bottom-1 z-30 mt-auto flex shrink-0 justify-center pt-3 pb-1">
                    <div
                      role="navigation"
                      aria-label="Slide navigation"
                      className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 py-1.5 text-xs shadow-[var(--shadow-lift)] backdrop-blur-md"
                    >
                      <button
                        type="button"
                        disabled={safeSlideIndex <= 0}
                        onClick={() => goToSlide(safeSlideIndex - 1)}
                        aria-label="Previous slide"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>Back</span>
                      </button>

                      <span className="px-2.5 font-mono text-xs font-medium text-[var(--muted)] tabular-nums">
                        {safeSlideIndex + 1} / {totalSlides}
                      </span>

                      <button
                        type="button"
                        disabled={safeSlideIndex >= totalSlides - 1}
                        onClick={() => goToSlide(safeSlideIndex + 1)}
                        aria-label="Next slide"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[var(--accent)] px-4 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-4 w-4" />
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
          className={`fixed left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-lift)] ${
            isTextSlidesActive && totalSlides > 1 ? "bottom-20" : "bottom-5"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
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

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDefineSelection}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--bg)]"
              >
                <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                <span>Define</span>
              </button>

              <button
                type="button"
                onClick={() => setEditingNoteFor(selectionState.paragraphIndex)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--bg)]"
              >
                <MessageSquarePlus className="h-4 w-4" strokeWidth={1.75} />
                <span>Note</span>
              </button>

              <button
                type="button"
                onClick={() => addHighlight("idea", true)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
              >
                <Layers className="h-4 w-4" strokeWidth={1.75} />
                <span>Make flashcard</span>
              </button>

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

          {editingNoteFor !== null && (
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

      {/* Fixed Right Vertical Reader Tool Dock */}
      <nav
        aria-label="Reader tools"
        className="fixed right-6 sm:right-8 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] -translate-y-1/2 flex-col items-center gap-1 overflow-y-auto rounded-[16px] border border-[var(--border)] bg-[var(--surface)]/95 p-1.5 shadow-[var(--shadow-lift)] backdrop-blur-md"
      >
        {!embedded && (
          <>
            <Link
              href="/library"
              aria-label="Back to library"
              title="Back to library"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </Link>
            <span className="my-0.5 h-px w-6 bg-[var(--border)]" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          onClick={() => {
            setBookmarked((b) => !b);
            showBriefToast(bookmarked ? "Bookmark removed" : "Page bookmarked");
          }}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? "Remove bookmark" : "Bookmark this page"}
          title={bookmarked ? "Remove bookmark" : "Bookmark page"}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
            bookmarked
              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
              : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          <Bookmark
            className={`h-[18px] w-[18px] ${bookmarked ? "fill-current" : ""}`}
            strokeWidth={1.75}
          />
        </button>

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
            className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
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
          onClick={() =>
            setReadingLayout((prev) => (prev === "slides" ? "scroll" : "slides"))
          }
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
          className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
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

        <div className="flex flex-col items-center gap-1 rounded-[12px] border border-[var(--border)]/70 bg-[var(--surface-2)]/70 p-1">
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
            className={`inline-flex h-9 w-9 items-center justify-center rounded-[9px] transition-colors ${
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
              setActiveTool(null);
              setColorPickerOpen((v) => !v);
            }}
            aria-expanded={colorPickerOpen}
            aria-label={`Highlight color: ${selectedColorLabel}. Click to show all colors`}
            title={`Color: ${selectedColorLabel} · Choose from palette`}
            className={`inline-flex h-7 w-9 items-center justify-center rounded-[7px] transition-colors ${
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

        {showContentsRail && (
          <button
            type="button"
            onClick={() => toggleTool("toc")}
            aria-expanded={activeTool === "toc"}
            aria-label="Table of contents"
            title="Table of contents"
            className={`lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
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
          className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
            activeTool === "search"
              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
              : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={toggleSpeech}
          aria-pressed={speaking}
          aria-label={speaking ? "Stop reading aloud" : "Read aloud"}
          title={speaking ? "Stop reading aloud" : "Read aloud"}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
            speaking
              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
              : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          {speaking ? (
            <VolumeX className="h-[18px] w-[18px]" strokeWidth={1.75} />
          ) : (
            <Volume2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )}
        </button>

        <span className="my-0.5 h-px w-6 bg-[var(--border)]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => toggleTool("notes")}
          aria-expanded={activeTool === "notes"}
          aria-label={`Margin notes (${highlights.length})`}
          title={`Margin notes (${highlights.length})`}
          className={`relative inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors ${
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
      </nav>

      {/* Paint / WordPad Style Highlight Color Swatch Palette */}
      {colorPickerOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setColorPickerOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Highlight color palette"
            className="fixed right-[5.5rem] sm:right-24 top-1/2 z-50 w-[236px] -translate-y-1/2 rounded-[12px] border border-[var(--border)] bg-[var(--surface)]/95 p-3 shadow-[var(--shadow-lift)] backdrop-blur-md dialog-enter"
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

      {/* Anchored Reader Tool Popover */}
      {activeTool && (
        <aside
          aria-label={
            activeTool === "toc"
              ? "Table of contents"
              : activeTool === "search"
              ? "Search in book"
              : "Margin notes"
          }
          className="fixed right-[5.25rem] sm:right-24 top-1/2 z-50 w-[calc(100vw-6.5rem)] max-w-[22rem] max-h-[min(78dvh,36rem)] -translate-y-1/2 overflow-y-auto rounded-[16px] border border-[var(--border)] bg-[var(--surface)]/95 p-4 shadow-[var(--shadow-lift)] backdrop-blur-md dialog-enter"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
            <h3 className="font-serif text-base font-semibold text-[var(--text)]">
              {activeTool === "toc"
                ? "Contents"
                : activeTool === "search"
                ? "Search in Book"
                : `Margin Notes (${highlights.length})`}
            </h3>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              aria-label="Close panel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          {showContentsRail && activeTool === "toc" && renderTocList(() => setActiveTool(null))}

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
                  <div className="relative">
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search words in book..."
                      aria-label="Search in book"
                      className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                  {searchQuery.trim() ? (
                    <div className="space-y-2">
                      <p className="font-mono text-xs text-[var(--muted)]">
                        {matchingIndices.size} matching paragraph{matchingIndices.size === 1 ? "" : "s"}
                      </p>
                      {isTextSlidesActive && matchingSlideNumbers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {matchingSlideNumbers.slice(0, 18).map((slideNum) => (
                            <button
                              key={slideNum}
                              type="button"
                              onClick={() => goToSlide(slideNum - 1)}
                              className={`rounded-[8px] border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                                safeSlideIndex + 1 === slideNum
                                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                                  : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                              }`}
                            >
                              Slide {slideNum}
                            </button>
                          ))}
                        </div>
                      )}
                      {!isTextSlidesActive && matchingIndices.size > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from(matchingIndices)
                            .slice(0, 18)
                            .map((paraIdx, mIdx) => (
                              <button
                                key={paraIdx}
                                type="button"
                                onClick={() => {
                                  document
                                    .getElementById(`para-${paraIdx}`)
                                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                                }}
                                className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
                              >
                                Match {mIdx + 1}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--muted)]">
                      Type a word or phrase to highlight matching words and jump straight to them.
                    </p>
                  )}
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
          className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-lift)]"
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
          className="fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)] shadow-[var(--shadow-lift)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
