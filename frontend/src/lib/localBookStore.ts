import type { ReaderHighlight } from "@/components/reader/ReaderWorkspace";
import type { LibraryBook } from "@/components/library/BookshelfSpines";
import { parseEpubBlob, type ParsedChapter } from "@/lib/epubParser";
import { getSampleBook } from "@/lib/sampleBooks";
import type { BookItem } from "@/lib/types";

export type StickyBandColor = "yellow" | "emerald" | "coral" | "sky";

export interface BookRibbon {
  mode: "auto" | "pinned";
  paragraphIndex: number;
  pageNumber?: number;
  progressPercent: number;
  readingLayout?: "slides" | "scroll";
  pdfMode?: "canvas" | "text";
  label?: string;
  updatedAt: string;
}

export interface StickyBand {
  id: string;
  color: StickyBandColor;
  label: string;
  paragraphIndex: number;
  pageNumber?: number;
  createdAt: string;
}

export interface StoredLibraryBook extends LibraryBook {
  collection: string;
  folders?: string[];
  tags: string[];
  favourite: boolean;
  lastRead: string;
  lastOpenedAt?: number;
  highlightsCount: number;
  deletedAt?: string;
  coverDataUrl?: string;
  currentPage?: number;
  totalPages?: number;
  contentHash?: string;
  isLocalUpload?: boolean;
  ribbon?: BookRibbon;
}

export interface LibraryFolder {
  id: string;
  name: string;
  createdAt: string;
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
  ribbon?: BookRibbon | null;
  stickyBands: StickyBand[];
  error?: string;
}

export interface DailyReadingStats {
  date: string;
  pagesRead: number;
  wordsRead: number;
  activeSeconds: number;
  highlightsAdded: number;
  bandsAdded: number;
  cardsReviewed: number;
}

export interface ReadingStatsSnapshot {
  dailyGoalPages: number;
  dailyMinutesGoal: number;
  targetWpm: number;
  bestStreakDays: number;
  days: Record<string, DailyReadingStats>;
}

export interface LibraryStudyItem {
  id: string;
  bookId: string;
  bookTitle: string;
  kind: "highlight" | "band";
  text: string;
  note?: string;
  tag: string;
  accentColor: string;
  isFlashcard?: boolean;
}

const STORAGE_KEY_BOOKS = "sankalp-library-books-v1";
const STORAGE_KEY_TRASH = "sankalp-library-trash-v1";
const STORAGE_KEY_FOLDERS = "sankalp-library-folders-v1";
const STORAGE_KEY_HIGHLIGHTS_PREFIX = "sankalp-book-highlights-v1:";
const STORAGE_KEY_RIBBON_PREFIX = "sankalp-book-ribbon-v1:";
const STORAGE_KEY_BANDS_PREFIX = "sankalp-book-bands-v1:";
const STORAGE_KEY_STATS = "sankalp-reading-stats-v2";
const STORAGE_KEY_STATS_LEGACY = "sankalp-reading-stats-v1";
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
    lastRead: "Sample book",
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
    lastRead: "Sample book",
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
    lastRead: "Sample book",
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
    lastRead: "Sample book",
    highlightsCount: 24,
  },
];

const SERVER_SNAPSHOT: LibrarySnapshot = {
  books: [],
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
        books: rawBooks ? (JSON.parse(rawBooks) as StoredLibraryBook[]) : [],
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

const EMPTY_FOLDERS_SNAPSHOT: LibraryFolder[] = [];
let foldersInitialized = false;
let currentFoldersSnapshot: LibraryFolder[] = EMPTY_FOLDERS_SNAPSHOT;
const folderListeners = new Set<() => void>();

function notifyFolderListeners() {
  folderListeners.forEach((fn) => fn());
}

function ensureClientFolders(): LibraryFolder[] {
  if (typeof window === "undefined") return EMPTY_FOLDERS_SNAPSHOT;
  if (!foldersInitialized) {
    foldersInitialized = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_FOLDERS);
      currentFoldersSnapshot = raw ? (JSON.parse(raw) as LibraryFolder[]) : [];
    } catch {
      currentFoldersSnapshot = EMPTY_FOLDERS_SNAPSHOT;
    }
  }
  return currentFoldersSnapshot;
}

function persistFolders(next: LibraryFolder[]) {
  currentFoldersSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(next));
    } catch {
      // Ignore quota limits
    }
  }
  notifyFolderListeners();
}

export function subscribeFolders(callback: () => void): () => void {
  folderListeners.add(callback);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_FOLDERS) {
        foldersInitialized = false;
        ensureClientFolders();
        notifyFolderListeners();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      folderListeners.delete(callback);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    folderListeners.delete(callback);
  };
}

export function getFoldersSnapshot(): LibraryFolder[] {
  return ensureClientFolders();
}

export function getServerFoldersSnapshot(): LibraryFolder[] {
  return EMPTY_FOLDERS_SNAPSHOT;
}

export function createLibraryFolder(name: string): LibraryFolder | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const existing = ensureClientFolders();
  const duplicate = existing.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
  if (duplicate) return duplicate;
  const folder: LibraryFolder = {
    id: `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    createdAt: new Date().toISOString(),
  };
  persistFolders([...existing, folder]);
  return folder;
}

export function renameLibraryFolder(folderId: string, newName: string) {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const existing = ensureClientFolders();
  persistFolders(
    existing.map((f) => (f.id === folderId ? { ...f, name: trimmed } : f))
  );
}

export function deleteLibraryFolder(folderId: string) {
  const existing = ensureClientFolders();
  persistFolders(existing.filter((f) => f.id !== folderId));
  const snap = ensureClientSnapshot();
  persistSnapshot({
    books: snap.books.map((b) =>
      b.folders?.includes(folderId)
        ? { ...b, folders: b.folders.filter((id) => id !== folderId) }
        : b
    ),
    trash: snap.trash,
  });
}

export function copyBookToFolder(bookId: string, folderId: string) {
  const snap = ensureClientSnapshot();
  persistSnapshot({
    books: snap.books.map((b) => {
      if (b.id !== bookId) return b;
      const current = b.folders ?? [];
      if (current.includes(folderId)) return b;
      return { ...b, folders: [...current, folderId] };
    }),
    trash: snap.trash,
  });
}

export function moveBookToFolder(
  bookId: string,
  targetFolderId: string,
  fromFolderId?: string | null
) {
  const snap = ensureClientSnapshot();
  persistSnapshot({
    books: snap.books.map((b) => {
      if (b.id !== bookId) return b;
      const withoutSource = fromFolderId
        ? (b.folders ?? []).filter((id) => id !== fromFolderId)
        : (b.folders ?? []);
      const nextFolders = withoutSource.includes(targetFolderId)
        ? withoutSource
        : [...withoutSource, targetFolderId];
      return { ...b, folders: nextFolders };
    }),
    trash: snap.trash,
  });
}

export function removeBookFromFolder(bookId: string, folderId: string) {
  const snap = ensureClientSnapshot();
  persistSnapshot({
    books: snap.books.map((b) =>
      b.id === bookId
        ? { ...b, folders: (b.folders ?? []).filter((id) => id !== folderId) }
        : b
    ),
    trash: snap.trash,
  });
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

export function isBuiltInSampleBook(bookId: string): boolean {
  return bookId.startsWith("demo-");
}

export function getGuestUsedStorageBytes(
  books: Pick<StoredLibraryBook, "id" | "sizeBytes">[],
  trash: Pick<StoredLibraryBook, "id" | "sizeBytes">[] = []
): number {
  const sumActive = books.reduce(
    (sum, b) => (isBuiltInSampleBook(b.id) ? sum : sum + Math.max(0, b.sizeBytes || 0)),
    0
  );
  const sumTrash = trash.reduce(
    (sum, b) => (isBuiltInSampleBook(b.id) ? sum : sum + Math.max(0, b.sizeBytes || 0)),
    0
  );
  return sumActive + sumTrash;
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
    const usedBytes = getGuestUsedStorageBytes(currentSnap.books, currentSnap.trash);
    if (usedBytes + file.size > options.maxTotalBytes) {
      throw new Error("Storage full (100 MB limit). Remove unused books from Trash to free space.");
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
  const now = Date.now();

  if (
    target.progressPercent === clamped &&
    target.currentPage === currentPage &&
    target.status === status &&
    target.lastRead === "Just now" &&
    now - (target.lastOpenedAt ?? 0) < 30_000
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
            lastOpenedAt: now,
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
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(`${STORAGE_KEY_HIGHLIGHTS_PREFIX}${bookId}`);
      window.localStorage.removeItem(`${STORAGE_KEY_RIBBON_PREFIX}${bookId}`);
      window.localStorage.removeItem(`${STORAGE_KEY_BANDS_PREFIX}${bookId}`);
    } catch {
      // Ignore storage cleanup limits
    }
  }
  await deleteBookBlob(bookId);
}

function readJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getBookHighlights(bookId: string, fallback: ReaderHighlight[] = []): ReaderHighlight[] {
  return readJsonStorage<ReaderHighlight[]>(`${STORAGE_KEY_HIGHLIGHTS_PREFIX}${bookId}`, fallback);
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

export function getBookRibbon(bookId: string): BookRibbon | null {
  const stored = readJsonStorage<BookRibbon | null>(`${STORAGE_KEY_RIBBON_PREFIX}${bookId}`, null);
  if (stored) return stored;
  const book = getBookById(bookId);
  return book?.ribbon ?? null;
}

export function saveBookRibbon(bookId: string, ribbon: BookRibbon) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_RIBBON_PREFIX}${bookId}`, JSON.stringify(ribbon));
  } catch {
    // Ignore quota limits
  }
  const snap = ensureClientSnapshot();
  const existing = snap.books.find((b) => b.id === bookId);
  if (!existing) return;
  const now = Date.now();
  const isPinned = ribbon.mode === "pinned";
  persistSnapshot({
    ...snap,
    books: snap.books.map((b) =>
      b.id === bookId
        ? {
            ...b,
            ribbon,
            hasRibbon: isPinned,
            ribbonMode: ribbon.mode,
            ribbonLabel: isPinned ? ribbon.label : undefined,
            lastOpenedAt: now,
          }
        : b
    ),
  });
}

export function clearBookRibbon(bookId: string) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(`${STORAGE_KEY_RIBBON_PREFIX}${bookId}`);
    } catch {
      // Ignore storage limits
    }
  }
  const snap = ensureClientSnapshot();
  const existing = snap.books.find((b) => b.id === bookId);
  if (!existing) return;
  persistSnapshot({
    ...snap,
    books: snap.books.map((b) =>
      b.id === bookId
        ? {
            ...b,
            ribbon: undefined,
            hasRibbon: false,
            ribbonMode: undefined,
            ribbonLabel: undefined,
          }
        : b
    ),
  });
}

export function getBookStickyBands(bookId: string): StickyBand[] {
  return readJsonStorage<StickyBand[]>(`${STORAGE_KEY_BANDS_PREFIX}${bookId}`, []);
}

export function saveBookStickyBands(bookId: string, bands: StickyBand[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_BANDS_PREFIX}${bookId}`, JSON.stringify(bands));
  } catch {
    // Ignore quota limits
  }
  const snap = ensureClientSnapshot();
  const existing = snap.books.find((b) => b.id === bookId);
  if (existing && existing.stickyBandsCount !== bands.length) {
    persistSnapshot({
      ...snap,
      books: snap.books.map((b) =>
        b.id === bookId ? { ...b, stickyBandsCount: bands.length } : b
      ),
    });
  }
}

const SERVER_STATS_SNAPSHOT: ReadingStatsSnapshot = {
  dailyGoalPages: 20,
  dailyMinutesGoal: 25,
  targetWpm: 220,
  bestStreakDays: 0,
  days: {},
};

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

let statsInitialized = false;
let currentStatsSnapshot: ReadingStatsSnapshot = SERVER_STATS_SNAPSHOT;
const statsListeners = new Set<() => void>();

function notifyStatsListeners() {
  for (const listener of statsListeners) listener();
}

export function getLocalDateKey(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatRelativeReadDate(lastOpenedAt?: number, fallback?: string): string {
  if (!lastOpenedAt || !Number.isFinite(lastOpenedAt) || typeof window === "undefined") {
    return fallback ?? "Not started";
  }
  const now = new Date();
  const then = new Date(lastOpenedAt);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const diffDays = Math.round((startToday - startThen) / 86_400_000);

  if (diffDays <= 0) {
    const minsAgo = Math.floor((now.getTime() - lastOpenedAt) / 60_000);
    if (minsAgo < 2) return "Just now";
    if (minsAgo < 60) return `${minsAgo}m ago`;
    return "Today";
  }
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  const base = `${then.getDate()} ${MONTH_SHORT[then.getMonth()]}`;
  return then.getFullYear() === now.getFullYear() ? base : `${base} ${then.getFullYear()}`;
}

function getOffsetDateKey(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalDateKey(d);
}

function createInitialClientStats(): ReadingStatsSnapshot {
  return {
    dailyGoalPages: 20,
    dailyMinutesGoal: 25,
    targetWpm: 220,
    bestStreakDays: 0,
    days: {},
  };
}

function isLegacySeedEntry(dateKey: string, entry: DailyReadingStats): boolean {
  const seedSamples: Record<string, { pages: number; words: number; seconds: number }> = {
    [getOffsetDateKey(-5)]: { pages: 12, words: 3120, seconds: 840 },
    [getOffsetDateKey(-4)]: { pages: 16, words: 4280, seconds: 1120 },
    [getOffsetDateKey(-3)]: { pages: 14, words: 3860, seconds: 980 },
    [getOffsetDateKey(-2)]: { pages: 21, words: 5980, seconds: 1440 },
    [getOffsetDateKey(-1)]: { pages: 18, words: 5120, seconds: 1260 },
  };
  const sample = seedSamples[dateKey];
  return Boolean(
    sample &&
      entry.pagesRead === sample.pages &&
      entry.wordsRead === sample.words &&
      entry.activeSeconds === sample.seconds
  );
}

function ensureClientReadingStats(): ReadingStatsSnapshot {
  if (typeof window === "undefined") return SERVER_STATS_SNAPSHOT;
  if (!statsInitialized) {
    statsInitialized = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_STATS);
      if (raw) {
        currentStatsSnapshot = JSON.parse(raw) as ReadingStatsSnapshot;
      } else {
        const legacyRaw = window.localStorage.getItem(STORAGE_KEY_STATS_LEGACY);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw) as ReadingStatsSnapshot;
          const cleanDays: Record<string, DailyReadingStats> = {};
          for (const [k, v] of Object.entries(legacy.days ?? {})) {
            if (!isLegacySeedEntry(k, v)) {
              cleanDays[k] = v;
            }
          }
          const streak = computeConsecutiveStreak(cleanDays);
          currentStatsSnapshot = {
            dailyGoalPages: legacy.dailyGoalPages ?? 20,
            dailyMinutesGoal: legacy.dailyMinutesGoal ?? 25,
            targetWpm: legacy.targetWpm ?? 220,
            bestStreakDays: streak,
            days: cleanDays,
          };
        } else {
          currentStatsSnapshot = createInitialClientStats();
        }
        window.localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(currentStatsSnapshot));
      }
    } catch {
      currentStatsSnapshot = SERVER_STATS_SNAPSHOT;
    }
  }
  return currentStatsSnapshot;
}

function persistReadingStats(next: ReadingStatsSnapshot) {
  currentStatsSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(next));
    } catch {
      // Ignore quota limits
    }
  }
  notifyStatsListeners();
}

export function subscribeReadingStats(callback: () => void): () => void {
  statsListeners.add(callback);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_STATS) {
        statsInitialized = false;
        ensureClientReadingStats();
        notifyStatsListeners();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      statsListeners.delete(callback);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    statsListeners.delete(callback);
  };
}

export function getReadingStatsSnapshot(): ReadingStatsSnapshot {
  return ensureClientReadingStats();
}

export function getServerReadingStatsSnapshot(): ReadingStatsSnapshot {
  return SERVER_STATS_SNAPSHOT;
}

export const MAX_HUMAN_WPM = 650;

function computeConsecutiveStreak(
  days: Record<string, DailyReadingStats>,
  dailyGoalPages = 20
): number {
  const goal = Math.max(1, dailyGoalPages);
  const todayKey = getLocalDateKey();
  const hasToday = (days[todayKey]?.pagesRead ?? 0) >= goal;
  let offset = hasToday ? 0 : -1;
  let streak = 0;
  while (offset > -365) {
    const key = getOffsetDateKey(offset);
    const entry = days[key];
    if (!entry || entry.pagesRead < goal) {
      break;
    }
    streak++;
    offset--;
  }
  return streak;
}

export function recordReadingActivity(delta: {
  pagesDelta?: number;
  wordsDelta?: number;
  secondsDelta?: number;
  highlightsDelta?: number;
  bandsDelta?: number;
  cardsDelta?: number;
}) {
  const snap = ensureClientReadingStats();
  if (typeof window === "undefined") return;
  const p = delta.pagesDelta ?? 0;
  const w = delta.wordsDelta ?? 0;
  const s = delta.secondsDelta ?? 0;
  const h = delta.highlightsDelta ?? 0;
  const b = delta.bandsDelta ?? 0;
  const cards = delta.cardsDelta ?? 0;
  if (p <= 0 && w <= 0 && s <= 0 && h <= 0 && b <= 0 && cards <= 0) return;

  const key = getLocalDateKey();
  const prev = snap.days[key] ?? {
    date: key,
    pagesRead: 0,
    wordsRead: 0,
    activeSeconds: 0,
    highlightsAdded: 0,
    bandsAdded: 0,
    cardsReviewed: 0,
  };
  const nextDays: Record<string, DailyReadingStats> = {
    ...snap.days,
    [key]: {
      ...prev,
      pagesRead: prev.pagesRead + Math.max(0, Math.round(p)),
      wordsRead: prev.wordsRead + Math.max(0, Math.round(w)),
      activeSeconds: prev.activeSeconds + Math.max(0, Math.round(s)),
      highlightsAdded: prev.highlightsAdded + Math.max(0, Math.round(h)),
      bandsAdded: prev.bandsAdded + Math.max(0, Math.round(b)),
      cardsReviewed: prev.cardsReviewed + Math.max(0, Math.round(cards)),
    },
  };
  const streak = computeConsecutiveStreak(nextDays, snap.dailyGoalPages);
  persistReadingStats({
    ...snap,
    bestStreakDays: Math.max(snap.bestStreakDays, streak),
    days: nextDays,
  });
}

export function updateReadingGoals(patch: {
  dailyGoalPages?: number;
  dailyMinutesGoal?: number;
  targetWpm?: number;
}) {
  const snap = ensureClientReadingStats();
  persistReadingStats({
    ...snap,
    dailyGoalPages: patch.dailyGoalPages ?? snap.dailyGoalPages,
    dailyMinutesGoal: patch.dailyMinutesGoal ?? snap.dailyMinutesGoal,
    targetWpm: patch.targetWpm ?? snap.targetWpm,
  });
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const EMPTY_SERVER_TODAY: DailyReadingStats = {
  date: "1970-01-01",
  pagesRead: 0,
  wordsRead: 0,
  activeSeconds: 0,
  highlightsAdded: 0,
  bandsAdded: 0,
  cardsReviewed: 0,
};

const SERVER_WEEK_DAYS = Array.from({ length: 7 }, (_, i) => ({
  date: `seed-${i}`,
  label: WEEKDAY_SHORT[(i + 1) % 7],
  shortDate: "",
  pagesRead: 0,
  minutesRead: 0,
  wpm: 0,
  isToday: i === 6,
}));

const SERVER_MONTH_DAYS = Array.from({ length: 30 }, (_, i) => ({
  date: `seed-m-${i}`,
  label: "",
  shortDate: "",
  pagesRead: 0,
  minutesRead: 0,
  wpm: 0,
  isToday: i === 29,
}));

export function computeReadingMetrics(stats: ReadingStatsSnapshot) {
  if (typeof window === "undefined" || stats === SERVER_STATS_SNAPSHOT) {
    return {
      today: EMPTY_SERVER_TODAY,
      todayFormatted: "",
      weekDays: SERVER_WEEK_DAYS,
      monthDays: SERVER_MONTH_DAYS,
      weekPages: 0,
      weekMinutes: 0,
      monthPages: 0,
      monthMinutes: 0,
      totalWords: 0,
      totalMinutes: 0,
      totalHighlights: 0,
      totalBands: 0,
      activeWpm: 0,
      todayWpm: 0,
      overallWpm: 0,
      wpmDeltaPct: 0,
      pagesPerHour: 0,
      currentStreakDays: 0,
      bestStreakDays: stats.bestStreakDays,
      todayGoalDone: false,
    };
  }

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const todayFormatted = `${WEEKDAY_SHORT[now.getDay()]}, ${now.getDate()} ${MONTH_SHORT[now.getMonth()]} ${now.getFullYear()}`;

  const today: DailyReadingStats = stats.days[todayKey] ?? {
    date: todayKey,
    pagesRead: 0,
    wordsRead: 0,
    activeSeconds: 0,
    highlightsAdded: 0,
    bandsAdded: 0,
    cardsReviewed: 0,
  };

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const offset = i - 6;
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const key = getLocalDateKey(d);
    const entry = stats.days[key];
    const pages = entry?.pagesRead ?? 0;
    const secs = entry?.activeSeconds ?? 0;
    const words = entry?.wordsRead ?? 0;
    const wpm = secs >= 15 && words >= 30 ? Math.min(MAX_HUMAN_WPM, Math.max(70, Math.round((words / secs) * 60))) : 0;
    return {
      date: key,
      label: WEEKDAY_SHORT[d.getDay()],
      shortDate: `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`,
      pagesRead: pages,
      minutesRead: Math.round(secs / 60),
      wpm,
      isToday: offset === 0,
    };
  });

  const weekPages = weekDays.reduce((s, d) => s + d.pagesRead, 0);
  const weekMinutes = weekDays.reduce((s, d) => s + d.minutesRead, 0);

  const monthDays = Array.from({ length: 30 }, (_, i) => {
    const offset = i - 29;
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const key = getLocalDateKey(d);
    const entry = stats.days[key];
    const pages = entry?.pagesRead ?? 0;
    const secs = entry?.activeSeconds ?? 0;
    const words = entry?.wordsRead ?? 0;
    const wpm = secs >= 15 && words >= 30 ? Math.min(MAX_HUMAN_WPM, Math.max(70, Math.round((words / secs) * 60))) : 0;
    return {
      date: key,
      label: String(d.getDate()),
      shortDate: `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`,
      pagesRead: pages,
      minutesRead: Math.round(secs / 60),
      wpm,
      isToday: offset === 0,
    };
  });

  const monthPages = monthDays.reduce((s, d) => s + d.pagesRead, 0);
  const monthMinutes = monthDays.reduce((s, d) => s + d.minutesRead, 0);

  const allEntries = Object.values(stats.days);
  const totalWords = allEntries.reduce((s, d) => s + d.wordsRead, 0);
  const totalSeconds = allEntries.reduce((s, d) => s + d.activeSeconds, 0);
  const totalHighlights = allEntries.reduce((s, d) => s + d.highlightsAdded, 0);
  const totalBands = allEntries.reduce((s, d) => s + d.bandsAdded, 0);

  const calcWpm = (words: number, secs: number) =>
    secs >= 15 && words >= 30
      ? Math.min(MAX_HUMAN_WPM, Math.max(70, Math.round((words / secs) * 60)))
      : 0;

  const overallWpm = calcWpm(totalWords, totalSeconds);
  const todayWpm = calcWpm(today.wordsRead, today.activeSeconds);
  const activeWpm = todayWpm || overallWpm;

  const pastEntries = allEntries.filter((d) => d.date !== todayKey);
  const pastWords = pastEntries.reduce((s, d) => s + d.wordsRead, 0);
  const pastSecs = pastEntries.reduce((s, d) => s + d.activeSeconds, 0);
  const baselineWpm = calcWpm(pastWords, pastSecs);
  const wpmDeltaPct =
    todayWpm > 0 && baselineWpm > 0
      ? Math.round(((todayWpm - baselineWpm) / baselineWpm) * 100)
      : 0;

  const pagesPerHour = activeWpm > 0 ? Math.max(12, Math.round((activeWpm * 60) / 260)) : 0;
  const dailyGoal = Math.max(1, stats.dailyGoalPages);
  const currentStreakDays = computeConsecutiveStreak(stats.days, dailyGoal);
  const todayGoalDone = today.pagesRead >= dailyGoal;

  return {
    today,
    todayFormatted,
    weekDays,
    monthDays,
    weekPages,
    weekMinutes,
    monthPages,
    monthMinutes,
    totalWords,
    totalMinutes: Math.round(totalSeconds / 60),
    totalHighlights,
    totalBands,
    activeWpm,
    todayWpm,
    overallWpm,
    wpmDeltaPct,
    pagesPerHour,
    currentStreakDays,
    bestStreakDays: Math.max(stats.bestStreakDays, currentStreakDays),
    todayGoalDone,
  };
}

export function collectLibraryStudyFeed(books: StoredLibraryBook[]): LibraryStudyItem[] {
  if (typeof window === "undefined") return [];
  const items: LibraryStudyItem[] = [];
  const sorted = [...books].sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));

  for (const book of sorted) {
    const hls = getBookHighlights(book.id, []);
    for (let i = hls.length - 1; i >= 0; i--) {
      const hl = hls[i];
      const tag =
        hl.ink === "quote"
          ? "Quote"
          : hl.ink === "todo"
          ? "To-do"
          : hl.ink === "doubt"
          ? "Doubt"
          : "Idea";
      const defaultColor =
        hl.ink === "quote"
          ? "#4F8EC9"
          : hl.ink === "todo"
          ? "#2D8E62"
          : hl.ink === "doubt"
          ? "#C95D5D"
          : "#D4A359";
      items.push({
        id: `feed-hl-${book.id}-${hl.id}`,
        bookId: book.id,
        bookTitle: book.title,
        kind: "highlight",
        text: hl.text,
        note: hl.note,
        tag,
        accentColor: hl.colorHex ?? defaultColor,
        isFlashcard: hl.isFlashcard,
      });
    }

    const bands = getBookStickyBands(book.id);
    for (let i = bands.length - 1; i >= 0; i--) {
      const band = bands[i];
      const accentColor =
        band.color === "emerald"
          ? "#059669"
          : band.color === "coral"
          ? "#E11D48"
          : band.color === "sky"
          ? "#0284C7"
          : "#D97706";
      items.push({
        id: `feed-band-${book.id}-${band.id}`,
        bookId: book.id,
        bookTitle: book.title,
        kind: "band",
        text: band.label,
        tag: "Sticky Band",
        accentColor,
        isFlashcard: true,
      });
    }
  }

  return items;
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
  const ribbon = getBookRibbon(bookId);
  const stickyBands = getBookStickyBands(bookId);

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
      currentPage: book?.currentPage ?? ribbon?.pageNumber,
      totalPages: book?.totalPages,
      ribbon,
      stickyBands,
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
      ribbon,
      stickyBands,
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
      currentPage: book.currentPage ?? ribbon?.pageNumber ?? 1,
      totalPages: book.totalPages,
      ribbon,
      stickyBands,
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
        currentPage: book.currentPage,
        totalPages: book.totalPages,
        ribbon,
        stickyBands,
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
        ribbon,
        stickyBands,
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
    currentPage: book.currentPage,
    totalPages: book.totalPages,
    ribbon,
    stickyBands,
  };
}

export function clearAllLocalUserData(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY_BOOKS);
    window.localStorage.removeItem(STORAGE_KEY_TRASH);
    window.localStorage.removeItem(STORAGE_KEY_FOLDERS);
    window.localStorage.removeItem(STORAGE_KEY_STATS);
    window.localStorage.removeItem(STORAGE_KEY_STATS_LEGACY);

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith(STORAGE_KEY_HIGHLIGHTS_PREFIX) ||
          k.startsWith(STORAGE_KEY_RIBBON_PREFIX) ||
          k.startsWith(STORAGE_KEY_BANDS_PREFIX))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage removal errors
  }

  try {
    if ("indexedDB" in window) {
      window.indexedDB.deleteDatabase(IDB_NAME);
    }
  } catch {
    // Ignore IndexedDB errors
  }

  initialized = false;
  foldersInitialized = false;
  statsInitialized = false;
  currentSnapshot = { books: [], trash: [] };
  currentFoldersSnapshot = EMPTY_FOLDERS_SNAPSHOT;
  currentStatsSnapshot = createInitialClientStats();
  notifyListeners();
  notifyFolderListeners();
  notifyStatsListeners();
}

export function syncCloudBooksToStore(cloudBooks: BookItem[]): void {
  if (typeof window === "undefined") return;
  const snap = ensureClientSnapshot();
  const existingMap = new Map(snap.books.map((b) => [b.id, b]));
  const trashIds = new Set(snap.trash.map((b) => b.id));

  const synced: StoredLibraryBook[] = cloudBooks
    .filter((cb) => !trashIds.has(cb.id))
    .map((cb) => {
      const prev = existingMap.get(cb.id);
      return {
        id: cb.id,
        title: cb.title,
        author: cb.author,
        format: cb.format,
        originalFileName: cb.originalFileName,
        sizeBytes: cb.sizeBytes,
        createdAtUtc: cb.createdAtUtc,
        progressPercent: prev?.progressPercent ?? 0,
        status: prev?.status ?? "unread",
        currentPage: prev?.currentPage,
        totalPages: prev?.totalPages,
        coverDataUrl: prev?.coverDataUrl,
        lastRead: prev?.lastRead ?? "Uploaded",
        lastOpenedAt: prev?.lastOpenedAt ?? new Date(cb.createdAtUtc).getTime(),
        highlightsCount: prev?.highlightsCount ?? 0,
        stickyBandsCount: prev?.stickyBandsCount ?? 0,
        hasRibbon: prev?.hasRibbon,
        ribbonMode: prev?.ribbonMode,
        ribbonLabel: prev?.ribbonLabel,
        collection: prev?.collection ?? "My Books",
        folders: prev?.folders ?? [],
        tags: prev?.tags ?? [],
        favourite: prev?.favourite ?? false,
      };
    });

  const localOnly = snap.books.filter((b) => b.id.startsWith("local-"));
  persistSnapshot({
    books: [...synced, ...localOnly],
    trash: snap.trash,
  });
}

export interface SyncedBookMetaEntry {
  folders?: string[];
  favourite?: boolean;
  progressPercent?: number;
  status?: "reading" | "unread" | "finished";
  currentPage?: number;
  totalPages?: number;
  lastRead?: string;
  lastOpenedAt?: number;
  highlightsCount?: number;
  stickyBandsCount?: number;
  hasRibbon?: boolean;
  ribbonMode?: "auto" | "pinned";
  ribbonLabel?: string;
  highlights?: ReaderHighlight[];
  stickyBands?: StickyBand[];
  ribbon?: BookRibbon | null;
}

export function exportBookMetaMap(): Record<string, SyncedBookMetaEntry> {
  if (typeof window === "undefined") return {};
  const snap = ensureClientSnapshot();
  const map: Record<string, SyncedBookMetaEntry> = {};

  for (const book of snap.books) {
    let highlights: ReaderHighlight[] | undefined;
    let stickyBands: StickyBand[] | undefined;
    let ribbon: BookRibbon | null | undefined;
    try {
      const rawHl = window.localStorage.getItem(`${STORAGE_KEY_HIGHLIGHTS_PREFIX}${book.id}`);
      if (rawHl) highlights = JSON.parse(rawHl) as ReaderHighlight[];
      const rawBands = window.localStorage.getItem(`${STORAGE_KEY_BANDS_PREFIX}${book.id}`);
      if (rawBands) stickyBands = JSON.parse(rawBands) as StickyBand[];
      const rawRibbon = window.localStorage.getItem(`${STORAGE_KEY_RIBBON_PREFIX}${book.id}`);
      if (rawRibbon) ribbon = JSON.parse(rawRibbon) as BookRibbon;
    } catch {
      // Ignore malformed per-book cache
    }

    map[book.id] = {
      folders: book.folders ?? [],
      favourite: book.favourite,
      progressPercent: book.progressPercent,
      status: book.status,
      currentPage: book.currentPage,
      totalPages: book.totalPages,
      lastRead: book.lastRead,
      lastOpenedAt: book.lastOpenedAt,
      highlightsCount: book.highlightsCount,
      stickyBandsCount: book.stickyBandsCount,
      hasRibbon: book.hasRibbon,
      ribbonMode: book.ribbonMode,
      ribbonLabel: book.ribbonLabel,
      highlights,
      stickyBands,
      ribbon,
    };
  }

  return map;
}

export function hydrateWorkspaceStoresFromCloud(payload: {
  readingStatsJson?: string;
  foldersJson?: string;
  bookMetaJson?: string;
}): void {
  if (typeof window === "undefined") return;

  if (payload.readingStatsJson && payload.readingStatsJson !== "{}") {
    try {
      const parsed = JSON.parse(payload.readingStatsJson) as Partial<ReadingStatsSnapshot>;
      if (parsed && typeof parsed === "object" && parsed.days) {
        const merged: ReadingStatsSnapshot = {
          dailyGoalPages: parsed.dailyGoalPages ?? 20,
          dailyMinutesGoal: parsed.dailyMinutesGoal ?? 25,
          targetWpm: parsed.targetWpm ?? 220,
          bestStreakDays: parsed.bestStreakDays ?? 0,
          days: parsed.days,
        };
        persistReadingStats(merged);
      }
    } catch {
      // Ignore malformed stats JSON
    }
  }

  if (payload.foldersJson && payload.foldersJson !== "[]") {
    try {
      const parsed = JSON.parse(payload.foldersJson) as LibraryFolder[];
      if (Array.isArray(parsed)) {
        persistFolders(parsed);
      }
    } catch {
      // Ignore malformed folders JSON
    }
  }

  if (payload.bookMetaJson && payload.bookMetaJson !== "{}") {
    try {
      const metaMap = JSON.parse(payload.bookMetaJson) as Record<string, SyncedBookMetaEntry>;
      const snap = ensureClientSnapshot();
      const nextBooks = snap.books.map((book) => {
        const m = metaMap[book.id];
        if (!m) return book;
        try {
          if (Array.isArray(m.highlights)) {
            window.localStorage.setItem(
              `${STORAGE_KEY_HIGHLIGHTS_PREFIX}${book.id}`,
              JSON.stringify(m.highlights)
            );
          }
          if (Array.isArray(m.stickyBands)) {
            window.localStorage.setItem(
              `${STORAGE_KEY_BANDS_PREFIX}${book.id}`,
              JSON.stringify(m.stickyBands)
            );
          }
          if (m.ribbon) {
            window.localStorage.setItem(
              `${STORAGE_KEY_RIBBON_PREFIX}${book.id}`,
              JSON.stringify(m.ribbon)
            );
          }
        } catch {
          // Ignore quota errors
        }
        return {
          ...book,
          folders: m.folders ?? book.folders ?? [],
          favourite: m.favourite ?? book.favourite,
          progressPercent: m.progressPercent ?? book.progressPercent,
          status: m.status ?? book.status,
          currentPage: m.currentPage ?? book.currentPage,
          totalPages: m.totalPages ?? book.totalPages,
          lastRead: m.lastRead ?? book.lastRead,
          lastOpenedAt: m.lastOpenedAt ?? book.lastOpenedAt,
          highlightsCount: m.highlightsCount ?? book.highlightsCount,
          stickyBandsCount: m.stickyBandsCount ?? book.stickyBandsCount,
          hasRibbon: m.hasRibbon ?? book.hasRibbon,
          ribbonMode: m.ribbonMode ?? book.ribbonMode,
          ribbonLabel: m.ribbonLabel ?? book.ribbonLabel,
        };
      });
      persistSnapshot({ books: nextBooks, trash: snap.trash });
    } catch {
      // Ignore malformed book meta JSON
    }
  }
}
