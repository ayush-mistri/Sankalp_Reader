"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudDownload,
  CornerUpLeft,
  Eraser,
  Highlighter,
  Languages,
  Layers,
  List,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  SkipBack,
  SkipForward,
  Square,
  StickyNote,
  Trash2,
  Type,
  Volume2,
  X,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { capturePdfSelection, PdfCanvasViewer } from "@/components/reader/PdfCanvasViewer";
import { TranslatePopupDialog } from "@/components/reader/TranslatePopupDialog";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, ensureAuthSession } from "@/lib/api";
import { parseEpubBlob } from "@/lib/epubParser";
import type { ParsedChapter } from "@/lib/epubParser";
import {
  type BookRibbon,
  cacheCloudBookOffline,
  clearBookRibbon,
  getBookBlob,
  getBookHighlights,
  getBookRibbon,
  getLibrarySnapshot,
  isBookSavedOffline,
  loadLocalBookContent,
  MAX_HUMAN_WPM,
  parseTxtIntoParagraphs,
  recordReadingActivity,
  removeCloudBookOffline,
  saveBookBlob,
  saveBookHighlights,
  saveBookRibbon,
  updateBookCover,
  updateBookReadingProgress,
} from "@/lib/localBookStore";
import { useAuthSession } from "@/lib/useAuthSession";
import {
  useWorkspacePrefs,
} from "@/lib/workspaceModeStore";
import { getReaderDisplayPrefs, setReaderDisplayPrefs } from "@/lib/workspaceSync";

import {
  buildSpeechChunks,
  collectSearchOccurrences,
  DEFAULT_SLIDE_BUDGET,
  detectBookLanguage,
  findSlideIndexForParagraph,
  FONT_SIZE_PRESETS,
  formatSpeechRate,
  getTopVisibleParagraphIndex,
  hexToRgba,
  INK_OPTIONS,
  paginateParagraphs,
  PALETTE_COLORS,
  parseReaderImageParagraph,
  pickDefaultVoiceForLanguage,
  sortVoicesForLanguage,
  SPEECH_SPEED_PRESETS,
  toActualSpeechRate,
  type BookSlide,
  type InkType,
  type PdfHighlightRect,
  type ReaderHighlight,
  type SlideLayoutBudget,
  type SpeechChunk,
} from "./readerUtils";

export type { BookSlide, InkType, ReaderHighlight, SlideLayoutBudget };

interface ReaderWorkspaceProps {
  bookId: string;
  title: string;
  author: string;
  paragraphs: string[];
  initialHighlights: ReaderHighlight[];
  onBack?: () => void;
  embedded?: boolean;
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
    "toc" | "search" | "notes" | "speech" | "font" | null
  >(null);
  const { user } = useAuthSession();
  const hasProAccess = Boolean(
    user?.isAdmin || user?.plan === "Premium" || user?.isTrialActive
  );
  const isCloudBook = !bookId.startsWith("demo-") && !bookId.startsWith("local-");
  const [isSavedOffline, setIsSavedOffline] = useState(() => isBookSavedOffline(bookId));
  const [offlineBusy, setOfflineBusy] = useState(false);

  const [translateLang, setTranslateLang] = useState<string>(() => {
    if (typeof window === "undefined") return "gu";
    return window.localStorage.getItem("sankalp_translate_lang") || "gu";
  });
  const [translateTarget, setTranslateTarget] = useState<{
    sourceText: string;
    lockedPro: boolean;
  } | null>(null);

  const [readerFontSize, setReaderFontSize] = useState(16);
  const [selectionAnchor, setSelectionAnchor] = useState<{ top: number; left: number } | null>(null);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [ribbonMenuOpen, setRibbonMenuOpen] = useState(false);
  const [selectedInk, setSelectedInk] = useState<InkType>("idea");
  const [selectedColorHex, setSelectedColorHex] = useState("#FDE047");
  const [selectedColorLabel, setSelectedColorLabel] = useState("Yellow");

  const [displayTitle, setDisplayTitle] = useState(initialTitle);
  const [displayAuthor, setDisplayAuthor] = useState(initialAuthor);
  const [bookFormat, setBookFormat] = useState<string>(bookId.startsWith("demo-") ? "sample" : "txt");
  const [epubLanguage, setEpubLanguage] = useState<string | undefined>(undefined);
  const [activeParagraphs, setActiveParagraphs] = useState<string[]>(initialParagraphs);
  const [chapters, setChapters] = useState<ParsedChapter[]>([
    { title: "Ch 1 · Fundamentals", paragraphIndex: 0 },
    { title: "Ch 2 · Habits & Systems", paragraphIndex: Math.min(1, initialParagraphs.length - 1) },
    { title: "Ch 3 · Retention", paragraphIndex: Math.min(2, initialParagraphs.length - 1) },
  ]);
  const [loadingBook, setLoadingBook] = useState(!bookId.startsWith("demo-"));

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
  const allowMarginNotes = workspacePrefs.features.highlightsNotes;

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
      const nextTargetLines = Math.max(10, Math.floor((boxH - baseChrome) / lineH));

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
  }, [embedded]);
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfJumpTarget, setPdfJumpTarget] = useState<{ page: number; seq: number } | null>(null);
  const [pendingDeleteHighlight, setPendingDeleteHighlight] = useState<ReaderHighlight | null>(null);
  const [eraserOn, setEraserOn] = useState(false);

  // Highlights & margin notes
  const [highlights, setHighlights] = useState<ReaderHighlight[]>(() =>
    getBookHighlights(bookId, initialHighlights)
  );
  const [hlSeq, setHlSeq] = useState(1);

  // Search & TTS
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [speechStatus, setSpeechStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [speechRate, setSpeechRate] = useState(1);
  const [speechAutoTurn, setSpeechAutoTurn] = useState(true);
  const [speechVoiceURI, setSpeechVoiceURI] = useState("");
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [speechChunks, setSpeechChunks] = useState<SpeechChunk[]>([]);
  const [speechChunkIndex, setSpeechChunkIndex] = useState(0);
  const [activeSpeechWordRange, setActiveSpeechWordRange] = useState<{
    start: number;
    end: number;
  } | null>(null);

  const speechStatusRef = useRef<"idle" | "playing" | "paused">("idle");
  const speechRateRef = useRef(1);
  const speechAutoTurnRef = useRef(true);
  const speechVoiceURIRef = useRef("");
  const speechVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const bookLanguage = useMemo(
    () => detectBookLanguage(activeParagraphs, epubLanguage),
    [activeParagraphs, epubLanguage]
  );
  const bookLanguageRef = useRef(bookLanguage);
  useEffect(() => {
    bookLanguageRef.current = bookLanguage;
  }, [bookLanguage]);
  const sortedSpeechVoices = useMemo(
    () => sortVoicesForLanguage(speechVoices, bookLanguage),
    [speechVoices, bookLanguage]
  );
  const speechChunksRef = useRef<SpeechChunk[]>([]);
  const speechChunkIndexRef = useRef(0);
  const speechWordTimerRef = useRef<number | null>(null);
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
      const isCloud = !bookId.startsWith("demo-") && !bookId.startsWith("local-");
      const offlineBlob = isCloud ? await getBookBlob(bookId).catch(() => null) : null;
      const shouldUseOffline =
        !isCloud ||
        (Boolean(offlineBlob) &&
          (isBookSavedOffline(bookId) ||
            (typeof navigator !== "undefined" && !navigator.onLine)));
      const localContent = shouldUseOffline ? await loadLocalBookContent(bookId) : null;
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
        setRibbon(savedRibbon ?? null);
        ribbonRef.current = savedRibbon ?? null;
        setReadingLayout(targetLayout);

        if (localContent.pdfObjectUrl) {
          objectUrlToRevoke = localContent.pdfObjectUrl;
          setPdfUrl(localContent.pdfObjectUrl);
          const savedPage = Math.max(1, savedRibbon?.pageNumber ?? localContent.currentPage ?? 1);
          setCurrentPage(savedPage);

          setPdfMode("canvas");
          if (savedPage > 1) {
            setPdfJumpTarget((prev) => ({ page: savedPage, seq: (prev?.seq ?? 0) + 1 }));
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

      const session = await ensureAuthSession();
      if (!session || !active) {
        setLoadingBook(false);
        return;
      }

      try {
        const [{ downloadUrl }, highlightsRes] = await Promise.all([
          apiFetch<{ downloadUrl: string }>(`/api/books/${bookId}/download-url`),
          apiFetch<{
            highlights?: Array<{
              id: string;
              inkType: string;
              pageNumber: number;
              selectedText: string;
              anchorJson?: string | null;
            }>;
          }>(`/api/reader/${bookId}/highlights`).catch(() => ({ highlights: [] })),
        ]);
        if (!active) return;

        const mappedHighlights: ReaderHighlight[] = (highlightsRes.highlights ?? []).map((row) => {
          let parsedAnchor: {
            paragraphIndex?: number;
            colorHex?: string;
            note?: string;
            isFlashcard?: boolean;
            pdfRects?: PdfHighlightRect[];
          } = {};
          if (row.anchorJson) {
            try {
              parsedAnchor = JSON.parse(row.anchorJson);
            } catch {
              // Ignore malformed anchor JSON
            }
          }
          const ink: InkType =
            row.inkType === "quote" || row.inkType === "doubt" || row.inkType === "todo"
              ? row.inkType
              : "idea";
          return {
            id: row.id,
            paragraphIndex:
              typeof parsedAnchor.paragraphIndex === "number"
                ? parsedAnchor.paragraphIndex
                : row.pageNumber,
            text: row.selectedText,
            ink,
            colorHex:
              parsedAnchor.colorHex ??
              INK_OPTIONS.find((o) => o.type === ink)?.color ??
              "#FDE047",
            note: parsedAnchor.note,
            isFlashcard: parsedAnchor.isFlashcard,
            pdfRects: Array.isArray(parsedAnchor.pdfRects) ? parsedAnchor.pdfRects : undefined,
          };
        });
        setHighlights(mappedHighlights);
        saveBookHighlights(bookId, mappedHighlights);

        const storedFormat =
          getLibrarySnapshot().books.find((b) => b.id === bookId)?.format ?? "pdf";
        setBookFormat(storedFormat);

        const localRib = getBookRibbon(bookId);

        if (storedFormat === "epub" || storedFormat === "txt") {
          setPdfUrl(null);
          let blob: Blob | null = null;
          try {
            const fileRes = await fetch(downloadUrl);
            if (fileRes.ok) {
              blob = await fileRes.blob();
              await saveBookBlob(bookId, blob).catch(() => {});
            }
          } catch {
            // Fall back to IndexedDB copy below if available
          }
          if (!blob && offlineBlob) {
            blob = offlineBlob;
          }
          if (!blob) throw new Error("Failed to download book file.");
          if (!active) return;

          if (storedFormat === "epub") {
            const parsed = await parseEpubBlob(blob);
            if (!active) return;
            const chStarts = parsed.chapters.map((c) => c.paragraphIndex);
            activeParagraphsRef.current = parsed.paragraphs;
            chapterStartsRef.current = chStarts;
            setActiveParagraphs(parsed.paragraphs);
            setChapters(parsed.chapters);
            if (parsed.author) setDisplayAuthor(parsed.author);
            if (parsed.language) setEpubLanguage(parsed.language);
            if (parsed.coverDataUrl) updateBookCover(bookId, parsed.coverDataUrl);
          } else {
            const parsed = parseTxtIntoParagraphs(await blob.text());
            if (!active) return;
            const chStarts = parsed.chapters.map((c) => c.paragraphIndex);
            activeParagraphsRef.current = parsed.paragraphs;
            chapterStartsRef.current = chStarts;
            setActiveParagraphs(parsed.paragraphs);
            setChapters(parsed.chapters);
          }

          if (localRib) {
            setRibbon(localRib);
            ribbonRef.current = localRib;
            if (localRib.readingLayout) setReadingLayout(localRib.readingLayout);
          }
          const resumePara = Math.max(0, localRib?.paragraphIndex ?? 0);
          anchorParaRef.current = resumePara;
          if (resumePara > 0) {
            const targetSlides = paginateParagraphs(
              activeParagraphsRef.current,
              slideBudgetRef.current,
              chapterStartsRef.current
            );
            const targetSlideIdx = findSlideIndexForParagraph(resumePara, targetSlides);
            setSlideState({ index: targetSlideIdx, dir: "next", moved: false });
            setScrollParaIndex(resumePara);
          }
        } else {
          let resolvedPdfUrl = downloadUrl;
          if (offlineBlob) {
            objectUrlToRevoke = URL.createObjectURL(offlineBlob);
            resolvedPdfUrl = objectUrlToRevoke;
          }
          setPdfUrl(resolvedPdfUrl);
          setPdfMode("canvas");
          const page = Math.max(1, localRib?.pageNumber ?? 1);
          setCurrentPage(page);
          if (page > 1) {
            setPdfJumpTarget((prev) => ({ page, seq: (prev?.seq ?? 0) + 1 }));
          }
          if (localRib) {
            setRibbon(localRib);
            ribbonRef.current = localRib;
            if (localRib.readingLayout) setReadingLayout(localRib.readingLayout);
          }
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
      const wordsDelta = validRead
        ? Math.min(220, Math.round((dwellSec / 60) * MAX_HUMAN_WPM))
        : 0;
      const pdfPageDone = validRead && dwellSec >= 10;
      if (validRead || sec > 0) {
        recordReadingActivity({
          pagesDelta: pdfPageDone ? 1 : 0,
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
    },
    [bookId, readingLayout, flushActiveSeconds, consumePageDwellSeconds]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    let mounted = true;
    const timer = window.setTimeout(() => {
      if (!mounted) return;
      const savedPrefs = getReaderDisplayPrefs();
      if (typeof savedPrefs.speechRate === "number" && savedPrefs.speechRate >= 0.5 && savedPrefs.speechRate <= 2) {
        setSpeechRate(savedPrefs.speechRate);
        speechRateRef.current = savedPrefs.speechRate;
      }
      if (savedPrefs.speechVoiceURI) {
        setSpeechVoiceURI(savedPrefs.speechVoiceURI);
        speechVoiceURIRef.current = savedPrefs.speechVoiceURI;
      }
      if (savedPrefs.speechAutoTurn === false) {
        setSpeechAutoTurn(false);
        speechAutoTurnRef.current = false;
      }
      if (typeof savedPrefs.readerFontSize === "number" && savedPrefs.readerFontSize >= 12 && savedPrefs.readerFontSize <= 26) {
        setReaderFontSize(savedPrefs.readerFontSize);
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

  function updateReaderFontSize(nextSize: number) {
    const clamped = Math.min(26, Math.max(12, Math.round(nextSize)));
    setReaderFontSize(clamped);
    setReaderDisplayPrefs({ readerFontSize: clamped });
  }

  function toggleTool(tool: "toc" | "search" | "notes" | "speech" | "font") {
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

  function saveHighlightItem(
    paragraphIndex: number,
    text: string,
    ink: InkType,
    asFlashcard = false,
    noteText?: string,
    colorHex?: string,
    pdfRects?: PdfHighlightRect[]
  ) {
    const resolvedHex =
      colorHex ?? INK_OPTIONS.find((o) => o.type === ink)?.color ?? selectedColorHex;
    const tempId = `hl-${bookId}-${hlSeq}-${highlights.length + 1}`;
    const trimmedNote = noteText?.trim() || undefined;
    const newItem: ReaderHighlight = {
      id: tempId,
      paragraphIndex,
      text,
      ink,
      colorHex: resolvedHex,
      note: trimmedNote,
      isFlashcard: asFlashcard,
      pdfRects,
    };
    const nextHighlights = [...highlights, newItem];
    setHighlights(nextHighlights);
    saveBookHighlights(bookId, nextHighlights);
    setHlSeq((s) => s + 1);
    recordReadingActivity({ highlightsDelta: 1 });

    if (!bookId.startsWith("demo-") && !bookId.startsWith("local-")) {
      apiFetch<{ highlight?: { id: string } }>(`/api/reader/${bookId}/highlights`, {
        method: "POST",
        body: JSON.stringify({
          inkType: ink,
          pageNumber: paragraphIndex,
          selectedText: text,
          anchorJson: JSON.stringify({
            paragraphIndex,
            colorHex: resolvedHex,
            note: trimmedNote,
            isFlashcard: asFlashcard,
            pdfRects,
          }),
        }),
      })
        .then((res) => {
          const savedId = res?.highlight?.id;
          if (!savedId) return;
          setHighlights((prev) => {
            const updated = prev.map((h) =>
              h.id === tempId ? { ...h, id: savedId } : h
            );
            saveBookHighlights(bookId, updated);
            return updated;
          });
        })
        .catch(() => {
          showBriefToast("Could not save highlight to cloud");
        });
    }
  }

  function removeHighlight(id: string) {
    const nextHighlights = highlights.filter((h) => h.id !== id);
    setHighlights(nextHighlights);
    saveBookHighlights(bookId, nextHighlights);
    showBriefToast("Highlight removed");

    if (!bookId.startsWith("demo-") && !bookId.startsWith("local-") && !id.startsWith("hl-")) {
      apiFetch(`/api/reader/${bookId}/highlights/${id}`, {
        method: "DELETE",
      }).catch(() => {
        showBriefToast("Could not delete highlight from cloud");
      });
    }
  }

  function handlePickColor(hex: string, ink: InkType, label: string, closeAfter: boolean) {
    setSelectedColorHex(hex);
    setSelectedColorLabel(label);
    setSelectedInk(ink);
    setEraserOn(false);
    if (closeAfter) {
      setColorPickerOpen(false);
    }
    showBriefToast(`${label} color active`);
  }

  function handleEraserClick() {
    const next = !eraserOn;
    setEraserOn(next);
    if (next) {
      setColorPickerOpen(false);
      setSelectionAnchor(null);
    }
    showBriefToast(next ? "Eraser ON — click any highlight to remove" : "Eraser turned off");
  }

  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const syncSelection = () => {
      if (eraserOn) {
        setSelectionAnchor(null);
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelectionAnchor(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 2) {
        setSelectionAnchor(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const startNode = range.startContainer;
      const startEl =
        startNode.nodeType === Node.ELEMENT_NODE
          ? (startNode as HTMLElement)
          : startNode.parentElement;
      const insideReader = Boolean(
        startEl?.closest("[data-pdf-page]") || startEl?.closest("[data-para-idx]")
      );
      if (!insideReader) {
        setSelectionAnchor(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) {
        setSelectionAnchor(null);
        return;
      }
      const pillHalfW = Math.min(114, Math.floor(window.innerWidth / 2) - 8);
      const centerX = Math.min(
        Math.max(pillHalfW, rect.left + rect.width / 2),
        window.innerWidth - pillHalfW
      );
      const showBelow = rect.bottom + 54 < window.innerHeight;
      const topY = showBelow ? rect.bottom + 10 : Math.max(12, rect.top - 46);
      setSelectionAnchor({ top: topY, left: centerX });
    };
    document.addEventListener("selectionchange", syncSelection);
    window.addEventListener("scroll", syncSelection, true);
    window.addEventListener("resize", syncSelection);
    return () => {
      document.removeEventListener("selectionchange", syncSelection);
      window.removeEventListener("scroll", syncSelection, true);
      window.removeEventListener("resize", syncSelection);
    };
  }, [eraserOn]);

  function handleApplySelectionHighlight() {
    if (typeof window === "undefined" || eraserOn) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionAnchor(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) {
      setSelectionAnchor(null);
      return;
    }

    const ink = selectedInk;
    const hex = selectedColorHex;
    const label = selectedColorLabel;

    const range = sel.getRangeAt(0);
    const startNode = range.startContainer;
    const startEl =
      startNode.nodeType === Node.ELEMENT_NODE
        ? (startNode as HTMLElement)
        : startNode.parentElement;

    const pdfPageEl = startEl?.closest<HTMLElement>("[data-pdf-page]");
    if (pdfPageEl) {
      const pageNum = Number.parseInt(pdfPageEl.dataset.pdfPage ?? "", 10);
      if (!Number.isNaN(pageNum)) {
        const captured = capturePdfSelection(
          pdfPageEl,
          pageNum,
          ink,
          hex,
          (pNum, capturedText, usedInk, colorHex, rects) => {
            saveHighlightItem(pNum, capturedText, usedInk, false, undefined, colorHex, rects);
            showBriefToast(`Highlighted in ${label}`);
          }
        );
        if (captured) setSelectionAnchor(null);
      }
      return;
    }

    const paraEl = startEl?.closest<HTMLElement>("[data-para-idx]");
    if (paraEl) {
      const paraIdx = Number.parseInt(paraEl.dataset.paraIdx ?? "", 10);
      if (!Number.isNaN(paraIdx)) {
        saveHighlightItem(paraIdx, text, ink, false, undefined, hex);
        sel.removeAllRanges();
        setSelectionAnchor(null);
        showBriefToast(`Highlighted in ${label}`);
      }
    }
  }

  function handleOpenTranslate() {
    if (typeof window === "undefined") return;
    const text = window.getSelection()?.toString().trim() ?? "";
    if (text.length < 1) return;
    window.getSelection()?.removeAllRanges();
    setSelectionAnchor(null);
    setTranslateTarget({
      sourceText: text,
      lockedPro: !hasProAccess,
    });
  }

  async function handleToggleOffline() {
    if (!isCloudBook || offlineBusy) return;
    if (!hasProAccess) {
      showBriefToast("Offline mode is a Pro feature — upgrade from Billing & Plan");
      return;
    }
    setOfflineBusy(true);
    try {
      if (isSavedOffline) {
        await removeCloudBookOffline(bookId);
        setIsSavedOffline(false);
        showBriefToast("Removed from offline storage");
      } else {
        const { downloadUrl } = await apiFetch<{ downloadUrl: string }>(
          `/api/books/${bookId}/download-url`
        );
        await cacheCloudBookOffline(bookId, downloadUrl);
        setIsSavedOffline(true);
        showBriefToast("Saved for offline reading");
      }
    } catch {
      showBriefToast("Could not update offline cache right now");
    } finally {
      setOfflineBusy(false);
    }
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
      const minDwell = prevWords > 60 ? 5 : 3;
      const validRead =
        changed && dwellSec >= minDwell && !creditedSlidesRef.current.has(safeSlideIndex);
      if (validRead) {
        creditedSlidesRef.current.add(safeSlideIndex);
      }
      const wordsDelta = validRead
        ? Math.min(prevWords, Math.round((dwellSec / 60) * MAX_HUMAN_WPM))
        : 0;
      const pageCompleted = validRead && wordsDelta >= Math.min(prevWords, 120);
      if (validRead || sec > 0) {
        recordReadingActivity({
          pagesDelta: pageCompleted ? 1 : 0,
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
        anchorParaRef.current = paragraphIndex;
        if (isTextSlidesActive) {
          const targetSlideIdx = findSlideIndexForParagraph(paragraphIndex, slides);
          goToSlide(targetSlideIdx);
        } else {
          furthestScrollParaRef.current = Math.max(furthestScrollParaRef.current, paragraphIndex);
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
        if (dwellSec >= minDwell && rawWords > 0) {
          wordsDelta = Math.min(rawWords, Math.round((dwellSec / 60) * MAX_HUMAN_WPM));
          const rawPages = Math.max(1, Math.round((topPara - furthestScrollParaRef.current) / 3));
          pagesDelta =
            wordsDelta >= 120 ? Math.min(rawPages, Math.max(1, Math.floor(wordsDelta / 200))) : 0;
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
      if (speechWordTimerRef.current !== null) {
        window.clearInterval(speechWordTimerRef.current);
        speechWordTimerRef.current = null;
      }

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
      utterance.rate = toActualSpeechRate(speechRateRef.current);
      if (speechVoiceURIRef.current) {
        const chosen = speechVoicesRef.current.find(
          (v) => v.voiceURI === speechVoiceURIRef.current
        );
        if (chosen) {
          utterance.voice = chosen;
          utterance.lang = chosen.lang;
        }
      } else {
        const matched = pickDefaultVoiceForLanguage(
          speechVoicesRef.current,
          bookLanguageRef.current
        );
        if (matched) {
          utterance.voice = matched;
          utterance.lang = matched.lang;
        } else {
          utterance.lang = bookLanguageRef.current;
        }
      }

      let boundaryFired = false;
      const wordMatches = Array.from(chunk.text.matchAll(/\S+/g));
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
          start: m.index ?? 0,
          end: (m.index ?? 0) + len,
          startRatio,
          endRatio: acc / totalChars,
        };
      });
      const estDurationMs = Math.max(600, (totalChars / (13.5 * Math.max(0.5, utterance.rate))) * 1000);
      if (wordTimings.length > 0) {
        setActiveSpeechWordRange({ start: wordTimings[0].start, end: wordTimings[0].end });
      } else {
        setActiveSpeechWordRange(null);
      }
      let elapsedMs = 0;
      let lastTick = Date.now();

      utterance.onstart = () => {
        if (gen !== speechGenRef.current) return;
        lastInteractionAtRef.current = Date.now();
        if (wordTimings.length === 0) return;
        lastTick = Date.now();
        speechWordTimerRef.current = window.setInterval(() => {
          if (gen !== speechGenRef.current || boundaryFired) {
            if (speechWordTimerRef.current !== null) {
              window.clearInterval(speechWordTimerRef.current);
              speechWordTimerRef.current = null;
            }
            return;
          }
          const now = Date.now();
          if (speechStatusRef.current === "playing") {
            elapsedMs += now - lastTick;
          }
          lastTick = now;
          const progress = Math.min(0.999, Math.max(0, elapsedMs / estDurationMs));
          const active =
            wordTimings.find((w) => progress >= w.startRatio && progress < w.endRatio) ??
            wordTimings[wordTimings.length - 1];
          setActiveSpeechWordRange((prev) =>
            prev && prev.start === active.start && prev.end === active.end
              ? prev
              : { start: active.start, end: active.end }
          );
        }, 140);
      };
      utterance.onboundary = (ev) => {
        if (gen !== speechGenRef.current) return;
        boundaryFired = true;
        if (speechWordTimerRef.current !== null) {
          window.clearInterval(speechWordTimerRef.current);
          speechWordTimerRef.current = null;
        }
        const start = Math.max(0, ev.charIndex);
        let end = ev.charLength && ev.charLength > 0 ? start + ev.charLength : start;
        if (end <= start) {
          const rest = chunk.text.slice(start);
          const match = rest.match(/^\S+/);
          end = start + (match ? match[0].length : 1);
        }
        setActiveSpeechWordRange({ start, end: Math.min(chunk.text.length, end) });
      };
      utterance.onend = () => {
        if (speechWordTimerRef.current !== null) {
          window.clearInterval(speechWordTimerRef.current);
          speechWordTimerRef.current = null;
        }
        if (gen !== speechGenRef.current || speechStatusRef.current !== "playing") return;
        setActiveSpeechWordRange(null);
        speakChunkAtRef.current(idx + 1, gen);
      };
      utterance.onerror = (ev) => {
        if (speechWordTimerRef.current !== null) {
          window.clearInterval(speechWordTimerRef.current);
          speechWordTimerRef.current = null;
        }
        if (gen !== speechGenRef.current) return;
        setActiveSpeechWordRange(null);
        if (ev.error === "canceled" || ev.error === "interrupted") return;
        speechStatusRef.current = "idle";
        setSpeechStatus("idle");
        showBriefToast("Read aloud interrupted by browser speech engine.");
      };

      window.speechSynthesis.speak(utterance);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && speechStatusRef.current === "playing") {
        speechStatusRef.current = "paused";
        speechNeedsRespeakRef.current = true;
        setSpeechStatus("paused");
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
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
    setReaderDisplayPrefs({ speechRate: clamped });
    resyncSpeechAfterAdjustment();
  }

  function updateSpeechVoice(nextVoiceURI: string) {
    setSpeechVoiceURI(nextVoiceURI);
    speechVoiceURIRef.current = nextVoiceURI;
    setReaderDisplayPrefs({ speechVoiceURI: nextVoiceURI || undefined });
    resyncSpeechAfterAdjustment();
  }

  function toggleSpeechAutoTurn() {
    const next = !speechAutoTurn;
    setSpeechAutoTurn(next);
    speechAutoTurnRef.current = next;
    setReaderDisplayPrefs({ speechAutoTurn: next });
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
    activeCharOffset?: number,
    activeSpeechText?: string
  ): React.ReactNode {
    const q = query.trim();
    if (!q) {
      if (!activeSpeechText) return segment;
      const speechPos = segment.indexOf(activeSpeechText);
      if (speechPos === -1) return segment;
      const before = segment.slice(0, speechPos);
      const spoken = segment.slice(speechPos, speechPos + activeSpeechText.length);
      const after = segment.slice(speechPos + activeSpeechText.length);
      const wordRange =
        activeSpeechWordRange &&
        activeSpeechWordRange.start < spoken.length &&
        activeSpeechWordRange.end > activeSpeechWordRange.start
          ? {
              start: Math.max(0, activeSpeechWordRange.start),
              end: Math.min(spoken.length, activeSpeechWordRange.end),
            }
          : null;
      return (
        <Fragment key={`${keyPrefix}-sp`}>
          {before}
          {wordRange ? (
            <span data-active-speech="true">
              {spoken.slice(0, wordRange.start)}
              <mark className="rounded-[3px] bg-[var(--accent)]/40 px-0.5 text-[var(--text)]">
                {spoken.slice(wordRange.start, wordRange.end)}
              </mark>
              {spoken.slice(wordRange.end)}
            </span>
          ) : (
            <mark
              data-active-speech="true"
              className="rounded-[4px] bg-[var(--accent)]/18 px-0.5 text-inherit underline decoration-[var(--accent)] decoration-2 underline-offset-4"
            >
              {spoken}
            </mark>
          )}
          {after}
        </Fragment>
      );
    }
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
    const activeSpeechChunk = speechStatus !== "idle" ? speechChunks[speechChunkIndex] : undefined;
    const activeSpeechText =
      activeSpeechChunk && activeSpeechChunk.paragraphIndex === idx ? activeSpeechChunk.text : undefined;
    const activeCharOffset =
      trimmedSearch &&
      activeOccurrence &&
      (isTextSlidesActive
        ? activeOccurrence.slideIndex === safeSlideIndex && activeOccurrence.itemIdx === itemIdx
        : activeOccurrence.paragraphIndex === idx)
        ? activeOccurrence.charOffset
        : undefined;

    const pHighlights = highlights.filter((h) => h.paragraphIndex === idx);
    if (pHighlights.length === 0) {
      return renderTextWithSearch(text, trimmedSearch, `p${idx}`, 0, activeCharOffset, activeSpeechText);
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
          onClick={(e) => {
            if (!eraserOn) return;
            e.stopPropagation();
            removeHighlight(first.id);
          }}
          title={eraserOn ? "Click to erase highlight" : undefined}
          className={`ink-mark ${first.colorHex ? "" : `ink-${first.ink}`} text-inherit ${
            eraserOn ? "cursor-pointer ring-1 ring-[#EF4444]/60 hover:opacity-70" : ""
          }`}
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
          onClick={(e) => {
            if (!eraserOn) return;
            e.stopPropagation();
            removeHighlight(r.hl.id);
          }}
          title={eraserOn ? "Click to erase highlight" : undefined}
          className={`ink-mark ${r.hl.colorHex ? "" : `ink-${r.hl.ink}`} text-inherit ${
            eraserOn ? "cursor-pointer ring-1 ring-[#EF4444]/60 hover:opacity-70" : ""
          }`}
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
                ? "overflow-x-hidden overflow-y-auto px-3.5 pt-3 pb-3 sm:pl-8 sm:pr-24 lg:pr-28 sm:py-5"
                : "overflow-x-hidden overflow-y-auto px-3.5 py-4 sm:pl-8 sm:pr-24 lg:pr-28 sm:py-6"
          }`}
        >
          <div
            className="mx-auto flex w-full min-w-0 min-h-full flex-1 flex-col"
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
                        : `${bookFormat.toUpperCase()} Document${pdfUrl ? " · Page View" : ""}`}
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

              {/* Offline Cache & Silk Reading Ribbon */}
              <div className="relative flex shrink-0 items-center gap-1.5">
                {isCloudBook && (
                  <button
                    type="button"
                    disabled={offlineBusy}
                    onClick={handleToggleOffline}
                    title={
                      !hasProAccess
                        ? "Offline mode (Pro feature)"
                        : isSavedOffline
                          ? "Saved offline · Click to remove"
                          : "Save book for offline reading"
                    }
                    aria-label={
                      isSavedOffline
                        ? "Saved for offline reading"
                        : "Save book for offline reading"
                    }
                    className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                      isSavedOffline
                        ? "border-[var(--accent-emerald)]/45 bg-[var(--accent-emerald)]/12 text-[var(--accent-emerald)]"
                        : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                    }`}
                  >
                    {offlineBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                    ) : isSavedOffline ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2} />
                    ) : (
                      <CloudDownload className="h-3 w-3 shrink-0" strokeWidth={2} />
                    )}
                    <span className="hidden sm:inline">
                      {isSavedOffline ? "Offline Ready" : "Save Offline"}
                    </span>
                  </button>
                )}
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

            {loadingBook ? (
              <div className="mt-8 flex flex-col items-center justify-center gap-3 rounded-[14px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--muted)]">
                <span
                  aria-hidden="true"
                  className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]"
                />
                <span className="font-medium text-[var(--text)]">
                  Loading book from your private vault...
                </span>
              </div>
            ) : pdfUrl ? (
              <div
                className={
                  isPdfCanvasSlides
                    ? "mt-2.5 flex min-h-0 w-full min-w-0 flex-1 flex-col"
                    : "mt-5 w-full min-w-0"
                }
              >
                <PdfCanvasViewer
                  fileUrl={pdfUrl}
                  initialPage={currentPage}
                  jumpTarget={pdfJumpTarget}
                  layoutMode={readingLayout}
                  onPageChange={handlePdfPageChange}
                  highlights={highlights}
                  eraserOn={eraserOn}
                  onRemoveHighlight={removeHighlight}
                />
              </div>
            ) : (
              <>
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
                  style={{ fontSize: `${readerFontSize}px` }}
                  className={`space-y-3 sm:space-y-4 font-serif leading-[1.68] sm:leading-[1.7] text-[var(--text)] ${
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
                    const parsedImage = parseReaderImageParagraph(para);
                    return (
                      <div
                        key={`${idx}-${itemIdx}`}
                        id={isFirstChunk ? `para-${idx}` : undefined}
                        className="relative scroll-mt-6"
                      >
                        {parsedImage ? (
                          <figure className="my-3 flex flex-col items-center">
                            <img
                              src={parsedImage.url}
                              alt={parsedImage.alt || "Book illustration"}
                              className="max-h-[58dvh] w-auto max-w-full rounded-[10px] border border-[var(--border)] object-contain shadow-sm"
                              loading="lazy"
                            />
                            {parsedImage.alt && (
                              <figcaption className="mt-1.5 text-center text-xs italic text-[var(--muted)]">
                                {parsedImage.alt}
                              </figcaption>
                            )}
                          </figure>
                        ) : (
                          <p
                            dir="auto"
                            data-para-idx={idx}
                          >
                            {renderParagraphWithHighlights(para, idx, itemIdx)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {isTextSlidesActive && totalSlides > 1 && (
                  <div className="mt-auto flex shrink-0 justify-center pt-3 sm:pt-4 pb-1 sticky bottom-1 z-30 pointer-events-none">
                    <div
                      role="navigation"
                      aria-label="Slide navigation"
                      className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs shadow-[var(--shadow-lift)] backdrop-blur-md"
                    >
                      <button
                        type="button"
                        disabled={safeSlideIndex <= 0}
                        onClick={() => goToSlide(safeSlideIndex - 1)}
                        aria-label="Previous slide"
                        className="inline-flex [@media(pointer:coarse)]:hidden min-h-[34px] sm:min-h-[38px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-4 font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        <span>Back</span>
                      </button>

                      <span className="px-2 sm:px-2.5 font-mono text-[11px] sm:text-xs font-medium text-[var(--muted)] tabular-nums">
                        {safeSlideIndex + 1} / {totalSlides}
                      </span>

                      <button
                        type="button"
                        disabled={safeSlideIndex >= totalSlides - 1}
                        onClick={() => goToSlide(safeSlideIndex + 1)}
                        aria-label="Next slide"
                        className="inline-flex [@media(pointer:coarse)]:hidden min-h-[34px] sm:min-h-[38px] items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 sm:px-4 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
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

        <div className="flex shrink-0 flex-row sm:flex-col items-center gap-1 rounded-[12px] border border-[var(--border)]/70 bg-[var(--surface-2)]/70 p-1">
          <button
            type="button"
            onClick={() => {
              closeToolPanel();
              setColorPickerOpen((v) => !v);
            }}
            aria-expanded={colorPickerOpen}
            aria-label={`Highlight color: ${selectedColorLabel}. Click to show all colors`}
            title={`Highlight color: ${selectedColorLabel} · Choose from palette`}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] transition-colors ${
              colorPickerOpen ? "bg-[var(--surface)] ring-1 ring-[var(--accent)]" : "hover:bg-[var(--surface)]"
            }`}
          >
            <span
              className="h-4 w-5 rounded-[4px] border border-black/25 shadow-sm ring-1 ring-[var(--border)]"
              style={{ backgroundColor: selectedColorHex }}
              aria-hidden="true"
            />
          </button>

            <button
              type="button"
              onClick={handleEraserClick}
              aria-pressed={eraserOn}
              aria-label={eraserOn ? "Turn off highlight eraser" : "Turn on highlight eraser"}
              title={
                eraserOn
                  ? "Eraser ON · Click any highlight to remove"
                  : "Highlight eraser · Click to erase highlights"
              }
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] transition-colors ${
                eraserOn
                  ? "bg-[var(--danger-bg)] text-[var(--danger-text)] ring-1 ring-[var(--danger-border)] shadow-sm"
                  : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              }`}
            >
              <Eraser className="h-[16px] w-[16px]" strokeWidth={1.75} />
            </button>
          </div>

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

        {!pdfUrl && (
          <button
            type="button"
            onClick={() => toggleTool("font")}
            aria-expanded={activeTool === "font"}
            aria-label={`Text size (${readerFontSize}px)`}
            title={`Text size (${readerFontSize}px)`}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
              activeTool === "font"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            }`}
          >
            <Type className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        )}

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

        {allowMarginNotes && (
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
      {activeTool && (activeTool !== "notes" || allowMarginNotes) && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={closeToolPanel}
            aria-hidden="true"
          />
          <aside
          aria-label={
            activeTool === "toc"
              ? "Table of contents"
              : activeTool === "search"
              ? "Search in book"
              : activeTool === "speech"
              ? "Read aloud controls"
              : activeTool === "font"
              ? "Text size controls"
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
                : activeTool === "font"
                ? "Text Size"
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

          {activeTool === "font" && (
            <div className="space-y-2.5">
              <div className="space-y-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateReaderFontSize(readerFontSize - 1)}
                    disabled={readerFontSize <= 12}
                    aria-label="Decrease text size"
                    className="inline-flex h-7 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    A−
                  </button>
                  <input
                    type="range"
                    min={12}
                    max={26}
                    step={1}
                    value={readerFontSize}
                    onChange={(e) => updateReaderFontSize(Number(e.target.value))}
                    aria-label="Font size slider"
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => updateReaderFontSize(readerFontSize + 1)}
                    disabled={readerFontSize >= 26}
                    aria-label="Increase text size"
                    className="inline-flex h-7 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    A+
                  </button>
                  <span className="min-w-[2.6rem] text-right font-mono text-[11px] font-semibold text-[var(--text)] tabular-nums">
                    {readerFontSize}px
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {FONT_SIZE_PRESETS.map((preset) => {
                    const activePreset = readerFontSize === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => updateReaderFontSize(preset)}
                        className={`rounded-[6px] border py-1 font-mono text-[10px] font-semibold transition-colors ${
                          activePreset
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                        }`}
                      >
                        {preset}px
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTool === "search" && (
            <div className="space-y-3">
              {pdfUrl ? (
                <div className="rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs text-[var(--muted)]">
                  <p>Text search is available for EPUB and TXT books.</p>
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
            <div className="space-y-1.5">
              {pdfUrl ? (
                <div className="rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)]">
                  <p>Read Aloud is available for EPUB and TXT books.</p>
                </div>
              ) : (
                <>
                  {/* Playback Transport */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepSpeechChunk(-1)}
                      disabled={speechStatus === "idle" || speechChunkIndex <= 0}
                      aria-label="Previous sentence"
                      title="Previous sentence"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                    >
                      <SkipBack className="h-3.5 w-3.5" strokeWidth={1.85} />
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
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      {speechStatus === "playing" ? (
                        <>
                          <Pause className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Pause</span>
                        </>
                      ) : speechStatus === "paused" ? (
                        <>
                          <Play className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Resume</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" strokeWidth={2} />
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
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)] disabled:opacity-40"
                    >
                      <Square className="h-3 w-3 fill-current" strokeWidth={1.85} />
                    </button>

                    <button
                      type="button"
                      onClick={() => stepSpeechChunk(1)}
                      disabled={
                        speechStatus === "idle" || speechChunkIndex >= speechChunks.length - 1
                      }
                      aria-label="Next sentence"
                      title="Next sentence"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                    >
                      <SkipForward className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </button>
                  </div>

                  {/* Speed Controls */}
                  <div className="space-y-1.5 rounded-[9px] border border-[var(--border)] bg-[var(--surface-2)] p-2">
                    <div className="flex items-center gap-2">
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateSpeechRate(speechRate - 0.1)}
                          disabled={speechRate <= 0.5}
                          aria-label="Decrease reading speed"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--surface)] text-[11px] font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                        >
                          −
                        </button>
                        <span className="min-w-[2.6rem] text-center font-mono text-[11px] font-semibold text-[var(--text)] tabular-nums">
                          {formatSpeechRate(speechRate)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateSpeechRate(speechRate + 0.1)}
                          disabled={speechRate >= 2}
                          aria-label="Increase reading speed"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--surface)] text-[11px] font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2}
                        step={0.05}
                        value={speechRate}
                        onChange={(e) => updateSpeechRate(Number(e.target.value))}
                        aria-label="Reading speed slider"
                        className="h-1 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
                      />
                    </div>

                    <div className="grid grid-cols-5 gap-1">
                      {SPEECH_SPEED_PRESETS.map((preset) => {
                        const activePreset = Math.abs(speechRate - preset) < 0.03;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => updateSpeechRate(preset)}
                            className={`rounded-[5px] border py-0.5 font-mono text-[10px] font-semibold transition-colors ${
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

                  {/* Voice & Auto-turn on one compact row */}
                  {(speechVoices.length > 0 || isTextSlidesActive) && (
                    <div className="relative space-y-1 text-xs">
                      <div className="flex items-center gap-1.5">
                        {speechVoices.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setVoiceMenuOpen((v) => !v)}
                            aria-expanded={voiceMenuOpen}
                            aria-label="Select reading voice"
                            className="flex min-h-[30px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-left text-[11px] text-[var(--text)] hover:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                          >
                            <span className="truncate">
                              {(() => {
                                const current = speechVoices.find((v) => v.voiceURI === speechVoiceURI);
                                if (!current) {
                                  const autoVoice = pickDefaultVoiceForLanguage(
                                    speechVoices,
                                    bookLanguage
                                  );
                                  if (autoVoice) {
                                    const shortAuto = autoVoice.name
                                      .replace(/^Microsoft\s+/i, "")
                                      .replace(/\s*-\s*.*$/, "")
                                      .trim();
                                    return `Auto: ${shortAuto} (${autoVoice.lang})`;
                                  }
                                  return `Auto (${bookLanguage.toUpperCase()})`;
                                }
                                const shortName = current.name
                                  .replace(/^Microsoft\s+/i, "")
                                  .replace(/\s*-\s*.*$/, "")
                                  .trim();
                                return `${shortName} (${current.lang})`;
                              })()}
                            </span>
                            <ChevronDown
                              className={`h-3 w-3 shrink-0 text-[var(--muted)] transition-transform ${
                                voiceMenuOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        )}

                        {isTextSlidesActive && (
                          <label className="flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1">
                            <input
                              type="checkbox"
                              checked={speechAutoTurn}
                              onChange={toggleSpeechAutoTurn}
                              className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
                            />
                            <span className="text-[11px] font-medium text-[var(--text)]">
                              Auto-turn
                            </span>
                          </label>
                        )}
                      </div>

                      {voiceMenuOpen && speechVoices.length > 0 && (
                        <div
                          role="listbox"
                          aria-label="Available reading voices"
                          className="max-h-36 w-full overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-1 shadow-[var(--shadow-paper)]"
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={speechVoiceURI === ""}
                            onClick={() => {
                              updateSpeechVoice("");
                              setVoiceMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-[6px] px-2 py-1 text-left text-[11px] transition-colors ${
                              speechVoiceURI === ""
                                ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                                : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                            }`}
                          >
                            <span className="truncate">
                              Auto ({bookLanguage.toUpperCase()})
                            </span>
                            {speechVoiceURI === "" && <Check className="h-3 w-3 shrink-0" />}
                          </button>
                          {sortedSpeechVoices.map((v) => {
                            const selected = speechVoiceURI === v.voiceURI;
                            const shortName = v.name
                              .replace(/^Microsoft\s+/i, "")
                              .replace(/\s*-\s*.*$/, "")
                              .trim();
                            return (
                              <button
                                key={v.voiceURI}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                  updateSpeechVoice(v.voiceURI);
                                  setVoiceMenuOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-[6px] px-2 py-1 text-left text-[11px] transition-colors ${
                                  selected
                                    ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                                    : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                                }`}
                              >
                                <span className="truncate">{shortName}</span>
                                <span
                                  className={`shrink-0 font-mono text-[10px] ${
                                    selected ? "text-[var(--accent-fg)]/85" : "text-[var(--muted)]"
                                  }`}
                                >
                                  {v.lang}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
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
        </>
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

      {selectionAnchor && !eraserOn && (
        <div
          role="toolbar"
          aria-label="Highlight or translate selected text"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          style={{
            top: `${selectionAnchor.top}px`,
            left: `${selectionAnchor.left}px`,
          }}
          className="fixed z-50 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-[var(--shadow-lift)] backdrop-blur-md"
        >
          <button
            type="button"
            onClick={handleApplySelectionHighlight}
            aria-label={`Highlight in ${selectedColorLabel}`}
            title={`Highlight in ${selectedColorLabel}`}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-[var(--text)] transition-transform hover:bg-[var(--surface-2)] active:scale-95"
          >
            <Highlighter className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
            <span>Highlight</span>
            <span
              className="h-2.5 w-2.5 rounded-full border border-black/25"
              style={{ backgroundColor: selectedColorHex }}
              aria-hidden="true"
            />
          </button>

          <div className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />

          <button
            type="button"
            onClick={handleOpenTranslate}
            aria-label="Translate selected text"
            title={hasProAccess ? "Translate selection" : "Translate (Pro feature)"}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition-transform hover:bg-[var(--surface-2)] active:scale-95"
          >
            <Languages className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
            <span>Translate</span>
          </button>
        </div>
      )}

      {translateTarget && (
        <TranslatePopupDialog
          sourceText={translateTarget.sourceText}
          initialTargetLang={translateLang}
          lockedPro={translateTarget.lockedPro}
          onChangeTargetLang={(lang) => {
            setTranslateLang(lang);
            try {
              window.localStorage.setItem("sankalp_translate_lang", lang);
            } catch {
              // Ignore storage failures
            }
          }}
          onToast={showBriefToast}
          onClose={() => setTranslateTarget(null)}
        />
      )}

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
