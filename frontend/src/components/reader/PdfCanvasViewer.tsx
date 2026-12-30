"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { TextLayer, type PDFDocumentProxy, type PDFPageProxy, type PageViewport } from "pdfjs-dist";
import { useCallback, useEffect, useRef, useState } from "react";
import type { InkType, PdfHighlightRect, ReaderHighlight } from "@/components/reader/readerUtils";

interface PdfCanvasViewerProps {
  fileUrl: string;
  initialPage?: number;
  jumpTarget?: { page: number; seq: number } | null;
  layoutMode?: "slides" | "scroll";
  onPageChange?: (page: number, totalPages: number) => void;
  highlights?: ReaderHighlight[];
  highlighterOn?: boolean;
  eraserOn?: boolean;
  activeInk?: InkType;
  activeColorHex?: string;
  onCreateHighlight?: (
    pageNum: number,
    text: string,
    ink: InkType,
    colorHex?: string,
    rects?: PdfHighlightRect[]
  ) => void;
  onRemoveHighlight?: (id: string) => void;
}

function mergeLineRects(rawRects: DOMRect[], wrapperRect: DOMRect): PdfHighlightRect[] {
  const sorted = [...rawRects].sort((a, b) => a.top - b.top || a.left - b.left);
  const lines: { left: number; top: number; right: number; bottom: number }[][] = [];

  for (const r of sorted) {
    const midY = (r.top + r.bottom) / 2;
    const targetLine = lines.find((line) => {
      const ref = line[0];
      const refMidY = (ref.top + ref.bottom) / 2;
      const maxH = Math.max(r.height, ref.bottom - ref.top);
      return Math.abs(midY - refMidY) < maxH * 0.55;
    });

    const box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    if (targetLine) {
      targetLine.push(box);
    } else {
      lines.push([box]);
    }
  }

  const merged: { left: number; top: number; right: number; bottom: number }[] = [];
  for (const line of lines) {
    line.sort((a, b) => a.left - b.left);
    let current = { ...line[0] };
    for (let i = 1; i < line.length; i++) {
      const next = line[i];
      if (next.left <= current.right + 4) {
        current.right = Math.max(current.right, next.right);
        current.top = Math.min(current.top, next.top);
        current.bottom = Math.max(current.bottom, next.bottom);
      } else {
        merged.push(current);
        current = { ...next };
      }
    }
    merged.push(current);
  }

  return merged.map((r) => ({
    x: Math.max(0, Math.min(1, Number(((r.left - wrapperRect.left) / wrapperRect.width).toFixed(4)))),
    y: Math.max(0, Math.min(1, Number(((r.top - wrapperRect.top) / wrapperRect.height).toFixed(4)))),
    w: Math.max(0.002, Math.min(1, Number(((r.right - r.left) / wrapperRect.width).toFixed(4)))),
    h: Math.max(0.004, Math.min(1, Number(((r.bottom - r.top) / wrapperRect.height).toFixed(4)))),
  }));
}

function capturePdfSelection(
  wrapperEl: HTMLElement | null,
  pageNum: number,
  highlighterOn: boolean,
  activeInk: InkType,
  activeColorHex: string | undefined,
  onCreateHighlight?: PdfCanvasViewerProps["onCreateHighlight"]
) {
  if (!highlighterOn || !onCreateHighlight || !wrapperEl || typeof window === "undefined") return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

  const text = sel.toString().trim();
  if (!text) return;

  const range = sel.getRangeAt(0);
  if (!wrapperEl.contains(range.commonAncestorContainer)) return;

  const wrapperRect = wrapperEl.getBoundingClientRect();
  if (wrapperRect.width <= 0 || wrapperRect.height <= 0) return;

  const rawRects = Array.from(range.getClientRects()).filter(
    (r) => r.width > 1 && r.height > 1 && r.height < wrapperRect.height * 0.5
  );
  if (rawRects.length === 0) return;

  const normalized = mergeLineRects(rawRects, wrapperRect);

  onCreateHighlight(pageNum, text, activeInk, activeColorHex, normalized);
  sel.removeAllRanges();
}

function PdfHighlightOverlay({
  highlights,
  pageNum,
  eraserOn,
  onRemoveHighlight,
}: {
  highlights: ReaderHighlight[];
  pageNum: number;
  eraserOn: boolean;
  onRemoveHighlight?: (id: string) => void;
}) {
  const pageHighlights = highlights.filter(
    (h) => h.paragraphIndex === pageNum && Array.isArray(h.pdfRects) && h.pdfRects.length > 0
  );
  if (pageHighlights.length === 0) return null;

  return (
    <div
      aria-hidden={!eraserOn}
      className={`pointer-events-none absolute inset-0 z-[6] ${eraserOn ? "pointer-events-auto" : ""}`}
    >
      {pageHighlights.map((h) => (
        <div
          key={h.id}
          className={`pointer-events-none absolute inset-0 mix-blend-multiply transition-opacity ${
            eraserOn ? "opacity-35 hover:opacity-60" : "opacity-35"
          }`}
        >
          {(h.pdfRects ?? []).map((rect, idx) => (
            <button
              key={`${h.id}-${idx}`}
              type="button"
              disabled={!eraserOn}
              onClick={(e) => {
                if (!eraserOn || !onRemoveHighlight) return;
                e.stopPropagation();
                onRemoveHighlight(h.id);
              }}
              title={eraserOn ? "Click to erase highlight" : h.text}
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
                backgroundColor: h.colorHex ?? "#FDE047",
              }}
              className={`absolute rounded-[2px] ${
                eraserOn
                  ? "pointer-events-auto cursor-pointer ring-1 ring-red-500/60"
                  : "pointer-events-none"
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

async function renderTextLayerOverlay(
  page: PDFPageProxy,
  viewport: PageViewport,
  container: HTMLDivElement | null,
  isCancelled: () => boolean
) {
  if (!container) return;
  container.replaceChildren();
  container.style.width = `${Math.floor(viewport.width)}px`;
  container.style.height = `${Math.floor(viewport.height)}px`;
  container.style.setProperty("--scale-factor", String(viewport.scale));
  container.style.setProperty("--total-scale-factor", String(viewport.scale));
  const textLayer = new TextLayer({
    textContentSource: page.streamTextContent(),
    container,
    viewport,
  });
  await textLayer.render();
  if (isCancelled()) {
    textLayer.cancel();
  }
}

interface PdfScrollPageProps {
  doc: PDFDocumentProxy;
  pageNum: number;
  scale: number;
  aspectRatio: number;
  onVisible: (pageNum: number) => void;
  highlights: ReaderHighlight[];
  highlighterOn: boolean;
  eraserOn: boolean;
  activeInk: InkType;
  activeColorHex?: string;
  onCreateHighlight?: PdfCanvasViewerProps["onCreateHighlight"];
  onRemoveHighlight?: (id: string) => void;
}

function PdfScrollPage({
  doc,
  pageNum,
  scale,
  aspectRatio,
  onVisible,
  highlights,
  highlighterOn,
  eraserOn,
  activeInk,
  activeColorHex,
  onCreateHighlight,
  onRemoveHighlight,
}: PdfScrollPageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pageWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(pageNum <= 2);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const root = el.closest("[data-reader-article-scroll], [data-reader-scroll-root]") as HTMLElement | null;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            if (entry.intersectionRatio >= 0.45) {
              onVisible(pageNum);
            }
          }
        }
      },
      {
        root,
        rootMargin: "420px 0px",
        threshold: [0.05, 0.45],
      }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNum, onVisible]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function draw() {
      try {
        const page = await doc.getPage(pageNum);
        if (cancelled) return;
        const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        const viewport = page.getViewport({ scale });
        const w = Math.floor(viewport.width);
        const h = Math.floor(viewport.height);
        setSize({ w, h });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTask = task;
        await task.promise;
        if (cancelled) return;
        await renderTextLayerOverlay(page, viewport, textLayerRef.current, () => cancelled);
      } catch {
        // Ignore cancellation
      }
    }

    draw();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, pageNum, scale, inView]);

  const fallbackW = Math.round(595 * scale);
  const fallbackH = Math.round(fallbackW * aspectRatio);

  return (
    <div
      ref={hostRef}
      data-pdf-scroll-page={pageNum}
      className="relative flex flex-col items-center scroll-mt-4"
    >
      <div
        ref={pageWrapRef}
        onMouseUp={() =>
          capturePdfSelection(
            pageWrapRef.current,
            pageNum,
            highlighterOn,
            activeInk,
            activeColorHex,
            onCreateHighlight
          )
        }
        onTouchEnd={() =>
          window.setTimeout(
            () =>
              capturePdfSelection(
                pageWrapRef.current,
                pageNum,
                highlighterOn,
                activeInk,
                activeColorHex,
                onCreateHighlight
              ),
            120
          )
        }
        className="relative overflow-hidden rounded-[6px] border border-[var(--border)] bg-white shadow-[var(--shadow-paper)]"
        style={{
          width: `${size?.w ?? fallbackW}px`,
          minHeight: `${size?.h ?? fallbackH}px`,
          maxWidth: "100%",
        }}
      >
        <canvas ref={canvasRef} className="block h-auto max-w-full bg-white" />
        <PdfHighlightOverlay
          highlights={highlights}
          pageNum={pageNum}
          eraserOn={eraserOn}
          onRemoveHighlight={onRemoveHighlight}
        />
        <div ref={textLayerRef} className="pdf-text-layer" />
      </div>
      <span className="mt-1.5 font-mono text-[10px] font-medium text-[var(--muted)] tabular-nums">
        Page {pageNum}
      </span>
    </div>
  );
}

export function PdfCanvasViewer({
  fileUrl,
  initialPage = 1,
  jumpTarget = null,
  layoutMode = "slides",
  onPageChange,
  highlights = [],
  highlighterOn = false,
  eraserOn = false,
  activeInk = "idea",
  activeColorHex,
  onCreateHighlight,
  onRemoveHighlight,
}: PdfCanvasViewerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const slideWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const slideTextLayerRef = useRef<HTMLDivElement | null>(null);
  const [loadedPdf, setLoadedPdf] = useState<{
    url: string;
    doc: PDFDocumentProxy;
    numPages: number;
    baseWidth: number;
    baseHeight: number;
  } | null>(null);
  const [pageState, setPageState] = useState<{
    url: string;
    page: number;
    input: string;
    dir: "next" | "prev";
    moved: boolean;
  }>({
    url: fileUrl,
    page: initialPage,
    input: String(initialPage),
    dir: "next",
    moved: false,
  });
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 820, h: 680 });
  const [pageDims, setPageDims] = useState<{ width: number; height: number } | null>(null);
  const [renderedKey, setRenderedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastJumpSeqRef = useRef(0);
  const restoredScrollUrlRef = useRef<string | null>(null);

  const pageNumber = pageState.url === fileUrl ? pageState.page : initialPage;
  const slideDir = pageState.url === fileUrl ? pageState.dir : "next";
  const hasMoved = pageState.url === fileUrl ? pageState.moved : false;

  // Measure container size dynamically so Slide mode auto-fits the PDF page cleanly without scrolling
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setStageSize((prev) =>
          Math.abs(prev.w - rect.width) >= 6 || Math.abs(prev.h - rect.height) >= 6
            ? { w: rect.width, h: rect.height }
            : prev
        );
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
  }, [layoutMode]);

  // Load PDF document once per fileUrl
  useEffect(() => {
    let cancelled = false;
    let activeTask: { destroy: () => Promise<void> } | null = null;

    async function loadDocument() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument({ url: fileUrl });
        activeTask = loadingTask;
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        const firstPage = await doc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        if (cancelled) return;
        setError(null);
        setPageDims({ width: vp.width, height: vp.height });
        setLoadedPdf({
          url: fileUrl,
          doc,
          numPages: doc.numPages,
          baseWidth: vp.width,
          baseHeight: vp.height,
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not open this PDF file.");
        }
      }
    }

    loadDocument();
    return () => {
      cancelled = true;
      if (activeTask) {
        activeTask.destroy().catch(() => {});
      }
    };
  }, [fileUrl]);

  const totalPages = loadedPdf?.url === fileUrl ? loadedPdf.numPages : 1;
  const safePage = Math.min(Math.max(1, pageNumber), totalPages);
  const baseW = pageDims?.width ?? loadedPdf?.baseWidth ?? 595;
  const baseH = pageDims?.height ?? loadedPdf?.baseHeight ?? 842;

  const computedFitScale =
    layoutMode === "slides"
      ? Math.min(
          Math.max(220, stageSize.w - 28) / baseW,
          Math.max(240, stageSize.h - 24) / baseH
        )
      : Math.min(Math.max(260, stageSize.w - 36), 900) / baseW;

  const effectiveScale = Math.max(
    0.35,
    Math.min(2.6, Number(computedFitScale.toFixed(3)))
  );
  const activeKey = `${fileUrl}:${safePage}:${effectiveScale}:${layoutMode}`;

  // Render active page in Slide mode
  useEffect(() => {
    if (layoutMode !== "slides" || !loadedPdf || loadedPdf.url !== fileUrl) return;
    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function renderActivePage() {
      try {
        const page = await loadedPdf!.doc.getPage(safePage);
        if (cancelled) return;

        const baseVp = page.getViewport({ scale: 1 });
        setPageDims((prev) =>
          !prev || Math.abs(prev.width - baseVp.width) > 1 || Math.abs(prev.height - baseVp.height) > 1
            ? { width: baseVp.width, height: baseVp.height }
            : prev
        );

        const fit = Math.min(
          Math.max(220, stageSize.w - 28) / baseVp.width,
          Math.max(240, stageSize.h - 24) / baseVp.height
        );
        const renderScale = Math.max(0.35, Math.min(2.6, fit));

        const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        const viewport = page.getViewport({ scale: renderScale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        activeRenderTask = renderTask;
        await renderTask.promise;
        if (cancelled) return;
        await renderTextLayerOverlay(page, viewport, slideTextLayerRef.current, () => cancelled);
        if (cancelled) return;

        setError(null);
        setRenderedKey(activeKey);
        onPageChange?.(safePage, loadedPdf!.numPages);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (!cancelled && !msg.toLowerCase().includes("cancel")) {
          setError(msg || "Could not render PDF page.");
        }
      }
    }

    renderActivePage();
    return () => {
      cancelled = true;
      activeRenderTask?.cancel();
    };
  }, [loadedPdf, fileUrl, safePage, layoutMode, stageSize.w, stageSize.h, activeKey, onPageChange]);

  const goToPage = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(1, next), totalPages);
      setPageState({
        url: fileUrl,
        page: clamped,
        input: String(clamped),
        dir: clamped >= safePage ? "next" : "prev",
        moved: true,
      });
      if (layoutMode === "scroll") {
        const target = document.querySelector(`[data-pdf-scroll-page="${clamped}"]`);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
        onPageChange?.(clamped, totalPages);
      }
    },
    [fileUrl, layoutMode, onPageChange, safePage, totalPages]
  );

  // Honor programmatic page jumps (from Silk Ribbon or Sticky Bands) across Slides & Scroll modes
  useEffect(() => {
    if (!jumpTarget || jumpTarget.seq === lastJumpSeqRef.current) return;
    if (!loadedPdf || loadedPdf.url !== fileUrl) return;
    const seq = jumpTarget.seq;
    const clamped = Math.min(Math.max(1, jumpTarget.page), loadedPdf.numPages);
    const rafId = requestAnimationFrame(() => {
      if (lastJumpSeqRef.current === seq) return;
      lastJumpSeqRef.current = seq;
      setPageState((prev) => ({
        url: fileUrl,
        page: clamped,
        input: String(clamped),
        dir: clamped >= (prev.url === fileUrl ? prev.page : initialPage) ? "next" : "prev",
        moved: true,
      }));
      if (layoutMode === "scroll") {
        const target = document.querySelector(`[data-pdf-scroll-page="${clamped}"]`);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
        onPageChange?.(clamped, loadedPdf.numPages);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [jumpTarget, loadedPdf, fileUrl, layoutMode, initialPage, onPageChange]);

  // Restore saved scroll page on initial load when opening in PDF Scroll mode
  useEffect(() => {
    if (layoutMode !== "scroll" || !loadedPdf || loadedPdf.url !== fileUrl) return;
    if (restoredScrollUrlRef.current === fileUrl) return;
    restoredScrollUrlRef.current = fileUrl;
    if (initialPage > 1) {
      const clamped = Math.min(initialPage, loadedPdf.numPages);
      requestAnimationFrame(() => {
        const target = document.querySelector(`[data-pdf-scroll-page="${clamped}"]`);
        target?.scrollIntoView({ behavior: "auto", block: "start" });
      });
    }
  }, [layoutMode, loadedPdf, fileUrl, initialPage]);

  const handleScrollVisible = useCallback(
    (visiblePage: number) => {
      setPageState((prev) => {
        if (prev.url === fileUrl && prev.page === visiblePage) return prev;
        return {
          url: fileUrl,
          page: visiblePage,
          input: String(visiblePage),
          dir: visiblePage >= prev.page ? "next" : "prev",
          moved: false,
        };
      });
      if (loadedPdf && loadedPdf.url === fileUrl) {
        onPageChange?.(visiblePage, loadedPdf.numPages);
      }
    },
    [fileUrl, loadedPdf, onPageChange]
  );

  useEffect(() => {
    if (layoutMode !== "slides") return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToPage(safePage + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPage(safePage - 1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [layoutMode, safePage, goToPage]);

  const isLoadingDoc = loadedPdf?.url !== fileUrl && !error;
  const isRenderingPage =
    layoutMode === "slides" && (isLoadingDoc || (renderedKey !== activeKey && !error));
  const slideClass = hasMoved
    ? slideDir === "next"
      ? "page-slide-next"
      : "page-slide-prev"
    : "";

  return (
    <div
      className={
        layoutMode === "slides"
          ? "flex min-h-0 flex-1 flex-col items-center gap-2"
          : "flex flex-col items-center gap-3"
      }
    >
      {error ? (
        <p className="w-full rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger-text)]">
          {error}
        </p>
      ) : layoutMode === "scroll" ? (
        <div
          ref={stageRef}
          className="relative flex w-full flex-col items-center gap-5"
        >
          {isLoadingDoc || !loadedPdf || loadedPdf.url !== fileUrl ? (
            <p className="py-12 text-xs font-medium text-[var(--muted)]">
              Opening PDF document...
            </p>
          ) : (
            Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <PdfScrollPage
                key={`${fileUrl}-scroll-${pageNum}`}
                doc={loadedPdf.doc}
                pageNum={pageNum}
                scale={effectiveScale}
                aspectRatio={baseH / Math.max(1, baseW)}
                onVisible={handleScrollVisible}
                highlights={highlights}
                highlighterOn={highlighterOn}
                eraserOn={eraserOn}
                activeInk={activeInk}
                activeColorHex={activeColorHex}
                onCreateHighlight={onCreateHighlight}
                onRemoveHighlight={onRemoveHighlight}
              />
            ))
          )}
        </div>
      ) : (
        <div
          ref={stageRef}
          onTouchStart={(e) => {
            if (e.touches.length > 1) {
              touchStartRef.current = null;
              return;
            }
            const t = e.changedTouches?.[0];
            if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            const end = e.changedTouches?.[0];
            touchStartRef.current = null;
            if (!start || !end) return;
            if (typeof window !== "undefined" && (window.visualViewport?.scale ?? 1) > 1.05) {
              return;
            }
            const dx = end.clientX - start.x;
            const dy = end.clientY - start.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              if (dx < 0 && safePage < totalPages) goToPage(safePage + 1);
              else if (dx > 0 && safePage > 1) goToPage(safePage - 1);
            }
          }}
          className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-auto"
        >
          {isRenderingPage && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--surface)]/75 text-xs font-medium text-[var(--muted)]">
              {isLoadingDoc ? "Opening PDF document..." : "Rendering page..."}
            </div>
          )}
          <div
            key={safePage}
            ref={slideWrapRef}
            onMouseUp={() =>
              capturePdfSelection(
                slideWrapRef.current,
                safePage,
                highlighterOn,
                activeInk,
                activeColorHex,
                onCreateHighlight
              )
            }
            onTouchEnd={() =>
              window.setTimeout(
                () =>
                  capturePdfSelection(
                    slideWrapRef.current,
                    safePage,
                    highlighterOn,
                    activeInk,
                    activeColorHex,
                    onCreateHighlight
                  ),
                120
              )
            }
            className={`relative ${slideClass}`}
          >
            <canvas ref={canvasRef} className="block rounded-[4px] bg-white shadow-sm" />
            <PdfHighlightOverlay
              highlights={highlights}
              pageNum={safePage}
              eraserOn={eraserOn}
              onRemoveHighlight={onRemoveHighlight}
            />
            <div ref={slideTextLayerRef} className="pdf-text-layer" />
          </div>
        </div>
      )}

      {!error && layoutMode === "slides" && totalPages > 1 && (
        <div className="pointer-events-none shrink-0 flex w-full justify-center pb-0.5">
          <div
            role="navigation"
            aria-label="PDF page navigation"
            className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs shadow-[var(--shadow-lift)] backdrop-blur-md"
          >
            <button
              type="button"
              disabled={safePage <= 1 || isLoadingDoc}
              onClick={() => goToPage(safePage - 1)}
              aria-label="Previous PDF page"
              className="inline-flex [@media(pointer:coarse)]:hidden min-h-[34px] sm:min-h-[36px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-4 font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Back</span>
            </button>

            <span className="px-2 sm:px-2.5 font-mono text-[11px] sm:text-xs font-medium text-[var(--muted)] tabular-nums">
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages || isLoadingDoc}
              onClick={() => goToPage(safePage + 1)}
              aria-label="Next PDF page"
              className="inline-flex [@media(pointer:coarse)]:hidden min-h-[34px] sm:min-h-[36px] items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 sm:px-4 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
