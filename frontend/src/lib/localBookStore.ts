import type { ReaderHighlight } from "@/components/reader/ReaderWorkspace";
import type { LibraryBook } from "@/components/library/BookshelfSpines";
import { parseEpubBlob, type ParsedChapter } from "@/lib/epubParser";
import { getSampleBook } from "@/lib/sampleBooks";

export interface StoredLibraryBook extends LibraryBook {
  collection: string;
  tags: string[];
  favourite: boolean;
  lastRead: string;
  highlightsCount: number;
  deletedAt?: string;
  coverDataUrl?: string;
  currentPage?: number;
  totalPages?: number;
  contentHash?: string;
  isLocalUpload?: boolean;
}

export type AddLocalBookResult =
  | { status: "added"; book: StoredLibraryBook }
  | { status: "duplicate-active"; book: StoredLibraryBook }
  | { status: "duplicate-trash"; book: StoredLibraryBook };

export interface LibrarySnapshot {
  books: StoredLibraryBook[];
  trash: StoredLibraryBook[];
}

export interface ResolvedBookContent {
  title: string;
  author: string;
  format: string;
  paragraphs: string[];
  chapters: ParsedChapter[];
  pdfObjectUrl?: string;
  highlights: ReaderHighlight[];
  currentPage?: number;
  totalPages?: number;
  error?: string;
}

const STORAGE_KEY_BOOKS = "sankalp-library-books-v1";
const STORAGE_KEY_TRASH = "sankalp-library-trash-v1";
const STORAGE_KEY_HIGHLIGHTS_PREFIX = "sankalp-book-highlights-v1:";
const IDB_NAME = "sankalp-book-files-v1";
const IDB_STORE = "blobs";

export const INITIAL_DEMO_BOOKS: StoredLibraryBook[] = [
  {
    id: "demo-1",
    title: "How to Take Smart Notes",
    author: "Sönke Ahrens",
    format: "pdf",
    originalFileName: "smart-notes.pdf",
    sizeBytes: 14_420_000,
    createdAtUtc: "2026-11-28T10:00:00Z",
    status: "reading",
    progressPercent: 64,
    collection: "Writing",
    tags: ["zettel", "thinking"],
    favourite: true,
    lastRead: "Today",
    highlightsCount: 18,
  },
  {
    id: "demo-2",
    title: "Meditations",
    author: "Marcus Aurelius",
    format: "epub",
    originalFileName: "meditations.epub",
    sizeBytes: 8_180_000,
    createdAtUtc: "2026-11-24T10:00:00Z",
    status: "reading",
    progressPercent: 32,
    collection: "Philosophy",
    tags: ["stoicism"],
    favourite: true,
    lastRead: "Yesterday",
    highlightsCount: 11,
  },
  {
    id: "demo-3",
    title: "Thinking in Systems",
    author: "Donella Meadows",
    format: "pdf",
    originalFileName: "thinking-in-systems.pdf",
    sizeBytes: 12_910_000,
    createdAtUtc: "2026-11-20T10:00:00Z",
    status: "reading",
    progressPercent: 48,
    collection: "Systems",
    tags: ["feedback", "models"],
    favourite: false,
    lastRead: "2 days ago",
    highlightsCount: 9,
  },
  {
    id: "demo-4",
    title: "The Art of Doing Science and Engineering",
    author: "Richard Hamming",
    format: "pdf",
    originalFileName: "hamming.pdf",
    sizeBytes: 6_850_000,
    createdAtUtc: "2026-11-15T10:00:00Z",
    status: "unread",
    progressPercent: 0,
    collection: "Systems",
    tags: ["craft"],
    favourite: false,
    lastRead: "Not started",
    highlightsCount: 0,
  },
  {
    id: "demo-5",
    title: "Letters from a Stoic",
    author: "Seneca",
    format: "txt",
    originalFileName: "seneca-letters.txt",
    sizeBytes: 1_680_000,
    createdAtUtc: "2026-11-05T10:00:00Z",
    status: "finished",
    progressPercent: 100,
    collection: "Philosophy",
    tags: ["stoicism", "letters"],
    favourite: false,
    lastRead: "Last week",
    highlightsCount: 24,
  },
];

const SERVER_SNAPSHOT: LibrarySnapshot = {
  books: INITIAL_DEMO_BOOKS,
  trash: [],
};

let initialized = false;
let currentSnapshot: LibrarySnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) listener();
}

function ensureClientSnapshot(): LibrarySnapshot {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!initialized) {
    initialized = true;
    try {
      const rawBooks = window.localStorage.getItem(STORAGE_KEY_BOOKS);
      const rawTrash = window.localStorage.getItem(STORAGE_KEY_TRASH);
      currentSnapshot = {
        books: rawBooks ? (JSON.parse(rawBooks) as StoredLibraryBook[]) : INITIAL_DEMO_BOOKS,
        trash: rawTrash ? (JSON.parse(rawTrash) as StoredLibraryBook[]) : [],
      };
    } catch {
      currentSnapshot = SERVER_SNAPSHOT;
    }
  }
  return currentSnapshot;
}

function persistSnapshot(next: LibrarySnapshot) {
  currentSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY_BOOKS, JSON.stringify(next.books));
      window.localStorage.setItem(STORAGE_KEY_TRASH, JSON.stringify(next.trash));
    } catch {
      // Ignore storage quota warnings on metadata; blobs reside in IndexedDB
    }
  }
  notifyListeners();
}

export function subscribeLibrary(callback: () => void): () => void {
  listeners.add(callback);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_BOOKS || e.key === STORAGE_KEY_TRASH) {
        initialized = false;
        ensureClientSnapshot();
        notifyListeners();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(callback);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    listeners.delete(callback);
  };
}

export function getLibrarySnapshot(): LibrarySnapshot {
  return ensureClientSnapshot();
}

export function getServerLibrarySnapshot(): LibrarySnapshot {
  return SERVER_SNAPSHOT;
}

export function getBookById(bookId: string): StoredLibraryBook | undefined {
  const snap = ensureClientSnapshot();
  return snap.books.find((b) => b.id === bookId) ?? snap.trash.find((b) => b.id === bookId);
}

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBookBlob(bookId: string, blob: Blob): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openFilesDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(blob, bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getBookBlob(bookId: string): Promise<Blob | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await openFilesDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(bookId);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteBookBlob(bookId: string): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openFilesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(bookId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup failures
  }
}

async function extractPdfMetadataAndCover(file: File): Promise<{
  title?: string;
  author?: string;
  coverDataUrl?: string;
  totalPages?: number;
}> {
  if (typeof document === "undefined") return {};
  const objectUrl = URL.createObjectURL(file);
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const loadingTask = pdfjs.getDocument({ url: objectUrl });
    const doc = await loadingTask.promise;
    try {
      const totalPages = doc.numPages;
      let title: string | undefined;
      let author: string | undefined;
      try {
        const meta = await doc.getMetadata();
        const info = meta.info as Record<string, unknown> | undefined;
        if (typeof info?.Title === "string" && info.Title.trim()) title = info.Title.trim();
        if (typeof info?.Author === "string" && info.Author.trim()) author = info.Author.trim();
      } catch {
        // Ignore missing PDF metadata
      }

      const page = await doc.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1, 240 / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");
      let coverDataUrl: string | undefined;
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        coverDataUrl = canvas.toDataURL("image/jpeg", 0.78);
      }
      return { title, author, coverDataUrl, totalPages };
    } finally {
      await loadingTask.destroy();
    }
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function computeFileSha256(file: File): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `${file.name.trim().toLowerCase()}::${file.size}`;
}

function findDuplicateBookInSnap(
  snap: LibrarySnapshot,
  fileName: string,
  sizeBytes: number,
  contentHash?: string
): { status: "duplicate-active" | "duplicate-trash"; book: StoredLibraryBook } | null {
  const normalizedName = fileName.trim().toLowerCase();
  const isMatch = (b: StoredLibraryBook) =>
    Boolean(contentHash && b.contentHash && b.contentHash === contentHash) ||
    (b.originalFileName.trim().toLowerCase() === normalizedName && b.sizeBytes === sizeBytes);

  const activeHit = snap.books.find(isMatch);
  if (activeHit) return { status: "duplicate-active", book: activeHit };

  const trashedHit = snap.trash.find(isMatch);
  if (trashedHit) return { status: "duplicate-trash", book: trashedHit };

  return null;
}

export async function addLocalUploadedBook(
  file: File,
  options?: { allowDuplicate?: boolean; maxTotalBytes?: number }
): Promise<AddLocalBookResult> {
  const contentHash = await computeFileSha256(file);
  const currentSnap = ensureClientSnapshot();

  if (!options?.allowDuplicate) {
    const dup = findDuplicateBookInSnap(currentSnap, file.name, file.size, contentHash);
    if (dup) {
      return dup;
    }
  }

  if (options?.maxTotalBytes !== undefined) {
    const usedBytes =
      currentSnap.books.reduce((sum, b) => sum + b.sizeBytes, 0) +
      currentSnap.trash.reduce((sum, b) => sum + b.sizeBytes, 0);
    if (usedBytes + file.size > options.maxTotalBytes) {
      throw new Error("Storage full (100 MB limit). Remove unused books or upgrade to Premium.");
    }
  }

  const extRaw = file.name.split(".").pop()?.toLowerCase();
  const format: "pdf" | "epub" | "txt" =
    extRaw === "pdf" ? "pdf" : extRaw === "epub" ? "epub" : "txt";
  const bookId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const fallbackTitle = file.name.replace(/\.[^/.]+$/, "");

  await saveBookBlob(bookId, file);

  let title = fallbackTitle;
  let author: string | null = "Uploaded Document";
  let coverDataUrl: string | undefined;
  let totalPages: number | undefined;

  if (format === "pdf") {
    const pdfMeta = await extractPdfMetadataAndCover(file);
    if (pdfMeta.title) title = pdfMeta.title;
    if (pdfMeta.author) author = pdfMeta.author;
    coverDataUrl = pdfMeta.coverDataUrl;
    totalPages = pdfMeta.totalPages;
  } else if (format === "epub") {
    try {
      const epubMeta = await parseEpubBlob(file);
      if (epubMeta.title) title = epubMeta.title;
      if (epubMeta.author) author = epubMeta.author;
      coverDataUrl = epubMeta.coverDataUrl;
    } catch {
      // Allow adding even if cover/metadata extraction hits edge formatting; reader reports clearly
    }
  }

  const snap = ensureClientSnapshot();
  const baseTitleLower = title.trim().toLowerCase();
  const sameTitleCount = snap.books.filter((b) => {
    const t = b.title.trim().toLowerCase();
    return t === baseTitleLower || t.startsWith(`${baseTitleLower} (`);
  }).length;
  const finalTitle = sameTitleCount > 0 ? `${title} (${sameTitleCount + 1})` : title;

  const added: StoredLibraryBook = {
    id: bookId,
    title: finalTitle,
    author,
    format,
    originalFileName: file.name,
    sizeBytes: file.size,
    createdAtUtc: new Date().toISOString(),
    status: "unread",
    progressPercent: 0,
    collection: "Uploads",
    tags: [format],
    favourite: false,
    lastRead: "Just added",
    highlightsCount: 0,
    coverDataUrl,
    totalPages,
    currentPage: 1,
    contentHash,
    isLocalUpload: true,
  };

  persistSnapshot({
    books: [added, ...snap.books],
    trash: snap.trash,
  });

  return { status: "added", book: added };
}

export function toggleBookFavourite(bookId: string) {
  const snap = ensureClientSnapshot();
  persistSnapshot({
    ...snap,
    books: snap.books.map((b) => (b.id === bookId ? { ...b, favourite: !b.favourite } : b)),
  });
}

export function updateBookMetadata(
  bookId: string,
  patch: Partial<Pick<StoredLibraryBook, "title" | "author" | "collection">>
) {
  const snap = ensureClientSnapshot();
  persistSnapshot({
    ...snap,
    books: snap.books.map((b) => (b.id === bookId ? { ...b, ...patch } : b)),
  });
}

export function updateBookReadingProgress(
  bookId: string,
  progressPercent: number,
  currentPage?: number,
  totalPages?: number
) {
  const snap = ensureClientSnapshot();
  const target = snap.books.find((b) => b.id === bookId);
  if (!target) return;
  const clamped = Math.min(100, Math.max(0, Math.round(progressPercent)));
  const status = clamped >= 99 ? "finished" : clamped > 0 ? "reading" : target.status;

  if (
    target.progressPercent === clamped &&
    target.currentPage === currentPage &&
    target.status === status &&
    target.lastRead === "Just now"
  ) {
    return;
  }

  persistSnapshot({
    ...snap,
    books: snap.books.map((b) =>
      b.id === bookId
        ? {
            ...b,
            progressPercent: clamped,
            currentPage: currentPage ?? b.currentPage,
            totalPages: totalPages ?? b.totalPages,
            status,
            lastRead: "Just now",
          }
        : b
    ),
  });
}

export function softDeleteBook(bookId: string): StoredLibraryBook | null {
  const snap = ensureClientSnapshot();
  const target = snap.books.find((b) => b.id === bookId);
  if (!target) return null;
  const trashed: StoredLibraryBook = { ...target, deletedAt: "Just now" };
  persistSnapshot({
    books: snap.books.filter((b) => b.id !== bookId),
    trash: [trashed, ...snap.trash],
  });
  return trashed;
}

export function restoreBookFromTrash(bookId: string) {
  const snap = ensureClientSnapshot();
  const target = snap.trash.find((b) => b.id === bookId);
  if (!target) return;
  const restored: StoredLibraryBook = { ...target, deletedAt: undefined };
  persistSnapshot({
    books: [restored, ...snap.books],
    trash: snap.trash.filter((b) => b.id !== bookId),
  });
}

export async function permanentlyDeleteBook(bookId: string) {
  const snap = ensureClientSnapshot();
  persistSnapshot({
    books: snap.books.filter((b) => b.id !== bookId),
    trash: snap.trash.filter((b) => b.id !== bookId),
  });
  await deleteBookBlob(bookId);
}

export function getBookHighlights(bookId: string, fallback: ReaderHighlight[] = []): ReaderHighlight[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_HIGHLIGHTS_PREFIX}${bookId}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as ReaderHighlight[];
  } catch {
    return fallback;
  }
}

export function saveBookHighlights(bookId: string, highlights: ReaderHighlight[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_HIGHLIGHTS_PREFIX}${bookId}`, JSON.stringify(highlights));
  } catch {
    // Ignore quota limits
  }
  const snap = ensureClientSnapshot();
  const existing = snap.books.find((b) => b.id === bookId);
  if (existing && existing.highlightsCount !== highlights.length) {
    persistSnapshot({
      ...snap,
      books: snap.books.map((b) =>
        b.id === bookId ? { ...b, highlightsCount: highlights.length } : b
      ),
    });
  }
}

export function parseTxtIntoParagraphs(text: string): {
  paragraphs: string[];
  chapters: ParsedChapter[];
} {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return {
      paragraphs: ["This text document appears to be empty."],
      chapters: [{ title: "Document", paragraphIndex: 0 }],
    };
  }
  let rawBlocks = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);

  if (rawBlocks.length <= 1 && normalized.includes("\n")) {
    rawBlocks = normalized
      .split("\n")
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }

  // Cap single pass render to 800 paragraphs to keep mobile & browser DOM responsive
  const paragraphs = rawBlocks.slice(0, 800);
  const chapters: ParsedChapter[] = [];
  for (let i = 0; i < paragraphs.length; i += 25) {
    chapters.push({
      title: `Section ${chapters.length + 1}`,
      paragraphIndex: i,
    });
  }
  return { paragraphs, chapters };
}

export interface PdfExtractResult {
  paragraphs: string[];
  chapters: ParsedChapter[];
  legacyFontDetected: boolean;
  isScanned: boolean;
  numPages: number;
  extractedPageCount: number;
}

function detectLegacyFontEncoding(lines: string[]): boolean {
  if (lines.length === 0) return false;
  const sample = lines.slice(0, 80).join(" ");
  const tokens = sample.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length < 6) return false;

  const glyphRemapRe =
    /[a-zA-Z][\[{\}÷×¤¼½¾±®«»ÞðÃÄÅËÏÖÜØÙÛÚÍÎÌÑÐ]|[\[{}÷×¤¼½¾±®«»ÞðÃÄÅËÏÖÜØÙÛÚÍÎÌÑÐ][a-zA-Z]/;
  let noisy = 0;
  for (const token of tokens) {
    if (glyphRemapRe.test(token)) noisy++;
  }
  return noisy >= 5 && noisy / tokens.length >= 0.05;
}

export async function extractPdfParagraphs(blobUrl: string): Promise<PdfExtractResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const loadingTask = pdfjs.getDocument({ url: blobUrl });
  const doc = await loadingTask.promise;
  try {
    const paragraphs: string[] = [];
    const chapters: ParsedChapter[] = [];
    const maxPages = Math.min(doc.numPages, 40);

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let current = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const text = item.str;
        current += (current && !current.endsWith(" ") && !text.startsWith(" ") ? " " : "") + text;
        if ("hasEOL" in item && item.hasEOL && current.trim().length > 65) {
          lines.push(current.trim());
          current = "";
        }
      }
      if (current.trim()) lines.push(current.trim());

      if (lines.length > 0) {
        chapters.push({ title: `Page ${pageNum}`, paragraphIndex: paragraphs.length });
        paragraphs.push(...lines);
      }
    }

    const isScanned = paragraphs.length === 0;
    const legacyFontDetected = !isScanned && detectLegacyFontEncoding(paragraphs);

    if (doc.numPages > maxPages && !isScanned) {
      paragraphs.push(
        `Showing extracted text for the first ${maxPages} of ${doc.numPages} pages. Switch back to Page View to browse all pages visually.`
      );
    }

    return {
      paragraphs: isScanned
        ? ["This PDF appears to be scanned images without embedded selectable text."]
        : paragraphs,
      chapters: chapters.length > 0 ? chapters : [{ title: "Page 1", paragraphIndex: 0 }],
      legacyFontDetected,
      isScanned,
      numPages: doc.numPages,
      extractedPageCount: maxPages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function runPdfOcrPages(
  blobUrl: string,
  options: {
    langs: string;
    startPage: number;
    endPage: number;
    onProgress?: (page: number, total: number) => void;
  }
): Promise<{
  paragraphs: string[];
  chapters: ParsedChapter[];
  numPages: number;
}> {
  const [pdfjs, { createWorker }] = await Promise.all([
    import("pdfjs-dist"),
    import("tesseract.js"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const loadingTask = pdfjs.getDocument({ url: blobUrl });
  const doc = await loadingTask.promise;
  const start = Math.max(1, options.startPage);
  const end = Math.min(doc.numPages, options.endPage);
  const langList = options.langs
    .split("+")
    .map((s) => s.trim())
    .filter(Boolean);
  const worker = await createWorker(langList.length > 0 ? langList : ["eng"]);

  try {
    const paragraphs: string[] = [];
    const chapters: ParsedChapter[] = [];
    const totalToScan = Math.max(1, end - start + 1);

    for (let pageNum = start; pageNum <= end; pageNum++) {
      options.onProgress?.(pageNum - start + 1, totalToScan);
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const { data } = await worker.recognize(canvas);
      const blocks = data.text
        .replace(/\r\n/g, "\n")
        .split(/\n\s*\n+/)
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter((p) => p.length > 0);

      if (blocks.length > 0) {
        chapters.push({ title: `Page ${pageNum}`, paragraphIndex: paragraphs.length });
        paragraphs.push(...blocks);
      }
      canvas.width = 0;
      canvas.height = 0;
    }

    return {
      paragraphs:
        paragraphs.length > 0
          ? paragraphs
          : ["No readable text recognized on the selected pages."],
      chapters: chapters.length > 0 ? chapters : [{ title: `Page ${start}`, paragraphIndex: 0 }],
      numPages: doc.numPages,
    };
  } finally {
    await worker.terminate();
    await loadingTask.destroy();
  }
}

export async function loadLocalBookContent(bookId: string): Promise<ResolvedBookContent | null> {
  const book = getBookById(bookId);
  const sample = getSampleBook(bookId);

  if (bookId.startsWith("demo-")) {
    return {
      title: book?.title ?? sample.title,
      author: book?.author ?? sample.author,
      format: book?.format ?? "txt",
      paragraphs: sample.paragraphs,
      chapters: [
        { title: "Ch 1 · Fundamentals", paragraphIndex: 0 },
        { title: "Ch 2 · Habits & Systems", paragraphIndex: Math.min(1, sample.paragraphs.length - 1) },
        { title: "Ch 3 · Retention", paragraphIndex: Math.min(2, sample.paragraphs.length - 1) },
      ],
      highlights: getBookHighlights(bookId, sample.highlights),
      currentPage: book?.currentPage,
      totalPages: book?.totalPages,
    };
  }

  if (!book) return null;

  const blob = await getBookBlob(bookId);
  if (!blob) {
    return {
      title: book.title,
      author: book.author ?? "Uploaded Document",
      format: book.format,
      paragraphs: [
        `The file "${book.originalFileName}" is not stored in this browser yet. Upload the file again to read its contents locally.`,
      ],
      chapters: [{ title: "Info", paragraphIndex: 0 }],
      highlights: getBookHighlights(bookId, []),
      error: "File bytes missing from browser cache.",
    };
  }

  if (book.format === "pdf") {
    const pdfObjectUrl = URL.createObjectURL(blob);
    return {
      title: book.title,
      author: book.author ?? "Uploaded PDF",
      format: "pdf",
      paragraphs: [],
      chapters: [{ title: "Page 1", paragraphIndex: 0 }],
      pdfObjectUrl,
      highlights: getBookHighlights(bookId, []),
      currentPage: book.currentPage ?? 1,
      totalPages: book.totalPages,
    };
  }

  if (book.format === "epub") {
    try {
      const parsed = await parseEpubBlob(blob);
      return {
        title: book.title || parsed.title || book.originalFileName,
        author: book.author || parsed.author || "Uploaded EPUB",
        format: "epub",
        paragraphs: parsed.paragraphs,
        chapters: parsed.chapters,
        highlights: getBookHighlights(bookId, []),
      };
    } catch (err) {
      return {
        title: book.title,
        author: book.author ?? "Uploaded EPUB",
        format: "epub",
        paragraphs: [
          err instanceof Error ? err.message : "Could not unpack this EPUB document.",
        ],
        chapters: [{ title: "Error", paragraphIndex: 0 }],
        highlights: [],
        error: err instanceof Error ? err.message : "Could not unpack this EPUB document.",
      };
    }
  }

  const text = await blob.text();
  const parsedTxt = parseTxtIntoParagraphs(text);
  return {
    title: book.title,
    author: book.author ?? "Uploaded TXT",
    format: "txt",
    paragraphs: parsedTxt.paragraphs,
    chapters: parsedTxt.chapters,
    highlights: getBookHighlights(bookId, []),
  };
}
