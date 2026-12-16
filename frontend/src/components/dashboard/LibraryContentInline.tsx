"use client";

import Link from "next/link";
import {
  BookOpen,
  Download,
  Edit3,
  Heart,
  LayoutGrid,
  Library as LibraryIcon,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ChangeEvent, DragEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  BookCoverPreview,
  BookshelfSpines,
  type LibraryBook,
} from "@/components/library/BookshelfSpines";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatBytes } from "@/lib/api";
import {
  addLocalUploadedBook,
  getBookBlob,
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  permanentlyDeleteBook,
  restoreBookFromTrash,
  softDeleteBook,
  subscribeLibrary,
  toggleBookFavourite,
  updateBookMetadata,
  type StoredLibraryBook,
} from "@/lib/localBookStore";
import { useWorkspacePrefs } from "@/lib/workspaceModeStore";

export function LibraryContentInline({ onOpenBook }: { onOpenBook?: (bookId: string) => void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { prefs: workspacePrefs } = useWorkspacePrefs();
  const showCollections = workspacePrefs.features.collectionsTags;
  const showHighlights = workspacePrefs.features.highlightsNotes;
  const { books, trash } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const [showTrash, setShowTrash] = useState(false);

  const [view, setView] = useState<"shelf" | "grid">("shelf");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "reading" | "finished" | "unread" | "favourites">("all");
  const [formatFilter, setFormatFilter] = useState<"all" | "pdf" | "epub" | "txt">("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("All");
  const [sortBy, setSortBy] = useState<"recent" | "title" | "author" | "size">("recent");

  const [isDragging, setIsDragging] = useState(false);
  const [uploadingTitle, setUploadingTitle] = useState<string | null>(null);
  const [recentUpload, setRecentUpload] = useState<StoredLibraryBook | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<{
    file: File;
    existingBook: StoredLibraryBook;
    inTrash: boolean;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [undoBook, setUndoBook] = useState<StoredLibraryBook | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    mode: "soft" | "permanent";
    book: LibraryBook | StoredLibraryBook;
  } | null>(null);
  const [editingBook, setEditingBook] = useState<StoredLibraryBook | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editCollection, setEditCollection] = useState("");

  const maxBytes = 100 * 1024 * 1024;

  const collections = useMemo(() => {
    const set = new Set(books.map((b) => b.collection).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books
      .filter((b) => {
        if (showCollections && collectionFilter !== "All" && b.collection !== collectionFilter) return false;
        if (formatFilter !== "all" && b.format !== formatFilter) return false;
        if (statusFilter === "favourites" && !b.favourite) return false;
        if (
          statusFilter !== "all" &&
          statusFilter !== "favourites" &&
          (b.status ?? "unread") !== statusFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          (b.author ?? "").toLowerCase().includes(q) ||
          b.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === "title") return a.title.localeCompare(b.title);
        if (sortBy === "author") return (a.author ?? "").localeCompare(b.author ?? "");
        if (sortBy === "size") return b.sizeBytes - a.sizeBytes;
        return new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime();
      });
  }, [books, searchQuery, statusFilter, formatFilter, collectionFilter, showCollections, sortBy]);

  async function handleFileProcess(file: File, allowDuplicate = false) {
    setUploadError(null);
    setRecentUpload(null);
    setDuplicateNotice(null);
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "epub" && ext !== "txt") {
      setUploadError("Unsupported file type. Please choose a PDF, EPUB, or TXT file.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError("File exceeds the 25 MB Free plan limit per file.");
      return;
    }

    setUploadingTitle(file.name);
    try {
      const result = await addLocalUploadedBook(file, {
        allowDuplicate,
        maxTotalBytes: maxBytes,
      });
      if (result.status === "added") {
        setRecentUpload(result.book);
      } else {
        setDuplicateNotice({
          file,
          existingBook: result.book,
          inTrash: result.status === "duplicate-trash",
        });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not save this book locally.");
    } finally {
      setUploadingTitle(null);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleFileProcess(file);
  }

  function handleDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileProcess(file);
  }

  function handleSoftDelete(book: LibraryBook) {
    setPendingDelete({ mode: "soft", book });
  }

  async function confirmPendingDelete() {
    if (!pendingDelete) return;
    const { mode, book } = pendingDelete;
    setPendingDelete(null);
    if (mode === "permanent") {
      await permanentlyDeleteBook(book.id);
      return;
    }
    const trashed = softDeleteBook(book.id);
    if (!trashed) return;
    setUndoBook(trashed);
    if (recentUpload?.id === book.id) setRecentUpload(null);
  }

  function handleUndoDelete() {
    if (!undoBook) return;
    restoreBookFromTrash(undoBook.id);
    setUndoBook(null);
  }

  function handleRestoreFromTrash(book: StoredLibraryBook) {
    restoreBookFromTrash(book.id);
  }

  async function handleDownloadBook(book: StoredLibraryBook) {
    const blob = await getBookBlob(book.id);
    if (!blob) {
      setUploadError(`"${book.title}" is a built-in preview volume. Upload your own PDF, EPUB, or TXT to download the source file.`);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = book.originalFileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleToggleFavourite(id: string) {
    toggleBookFavourite(id);
  }

  function openEditModal(book: StoredLibraryBook) {
    setEditingBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author ?? "");
    setEditCollection(book.collection);
  }

  function saveEditDetails() {
    if (!editingBook) return;
    updateBookMetadata(editingBook.id, {
      title: editTitle.trim() || editingBook.title,
      author: editAuthor.trim() || null,
      collection: editCollection.trim() || "General",
    });
    setEditingBook(null);
  }

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className="w-full space-y-6"
    >
      {/* Header + Upload */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Private Collection
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            {showTrash ? "Trash" : "Your Library"}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            {showTrash
              ? "Soft-deleted books can be restored anytime."
              : "Drag and drop PDF, EPUB, or TXT files anywhere across your desk."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowTrash((t) => !t)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            <Trash2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
            <span>{showTrash ? "Back to Library" : `Trash (${trash.length})`}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.epub,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="shadow-classic-card inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Upload className="h-4 w-4" strokeWidth={1.75} />
            Upload Book
          </button>
        </div>
      </div>

      {/* Featured Study Shelf Summary */}
      <div className="panel-enter hover-lift shadow-classic-card flex items-center gap-3 sm:gap-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
        <div className="photo-zoom shadow-classic-photo h-12 w-16 sm:h-16 sm:w-24 shrink-0 overflow-hidden rounded-[8px] border border-[var(--border)]">
          <img
            src="/images/classic-shelf.jpg"
            alt="Curated cloth-bound books on dark oak bookshelf"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
            {showCollections ? "Collection Summary" : "Library Summary"}
          </p>
          <p className="mt-0.5 font-serif text-[15px] sm:text-base font-semibold text-[var(--text)]">
            {books.length} active titles · {books.filter((b) => b.favourite).length} favourites
          </p>
          <p className="text-xs text-[var(--muted)]">
            {showCollections
              ? `Sorted cleanly across ${collections.length - 1} topic shelves.`
              : "Organized across 3D shelf and grid views."}
          </p>
        </div>
      </div>

      {isDragging && (
        <div className="rounded-[16px] border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] p-6 text-center text-sm font-semibold text-[var(--accent)]">
          Drop PDF, EPUB, or TXT to add to your library
        </div>
      )}

      {uploadingTitle && (
        <div className="panel-enter rounded-[12px] border border-[var(--accent)]/40 bg-[var(--surface)] px-4 py-3 text-xs font-medium text-[var(--text)]">
          Reading &amp; saving <span className="font-semibold text-[var(--accent)]">{uploadingTitle}</span> to your private vault...
        </div>
      )}

      {recentUpload && (
        <div className="panel-enter shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--accent)]/45 bg-[var(--surface)] px-4 py-3.5 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            {recentUpload.coverDataUrl && (
              <img
                src={recentUpload.coverDataUrl}
                alt={`${recentUpload.title} cover`}
                className="h-11 w-8 shrink-0 rounded-[4px] border border-[var(--border)] object-cover"
              />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)] truncate">
                Added &ldquo;{recentUpload.title}&rdquo; ({recentUpload.format.toUpperCase()})
              </p>
              <p className="text-[var(--muted)]">
                Saved locally across sessions · Ready to open inside your Study Desk reader.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/reader/${encodeURIComponent(recentUpload.id)}`}
              onClick={(e) => {
                if (onOpenBook) {
                  e.preventDefault();
                  onOpenBook(recentUpload.id);
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3.5 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Open &amp; Read
            </Link>
            <button
              type="button"
              onClick={() => setRecentUpload(null)}
              aria-label="Dismiss upload notice"
              className="p-1 text-[var(--muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {duplicateNotice && (
        <div
          role="status"
          className="panel-enter shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--eyebrow)]/55 bg-[var(--surface)] px-4 py-3.5 text-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            {duplicateNotice.existingBook.coverDataUrl && (
              <img
                src={duplicateNotice.existingBook.coverDataUrl}
                alt={`${duplicateNotice.existingBook.title} cover`}
                className="h-11 w-8 shrink-0 rounded-[4px] border border-[var(--border)] object-cover"
              />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)] truncate">
                {duplicateNotice.inTrash
                  ? `"${duplicateNotice.existingBook.title}" is already in your Trash`
                  : `"${duplicateNotice.existingBook.title}" is already in your library`}
              </p>
              <p className="text-[var(--muted)]">
                {duplicateNotice.inTrash
                  ? "Restore it to keep all your previous highlights and page progress, or save a fresh copy."
                  : "Skipped duplicate storage so your existing notes, highlights, and reading progress stay intact."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {duplicateNotice.inTrash ? (
              <button
                type="button"
                onClick={() => {
                  const book = duplicateNotice.existingBook;
                  restoreBookFromTrash(book.id);
                  setDuplicateNotice(null);
                  setRecentUpload(book);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3.5 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore from Trash
              </button>
            ) : (
              <Link
                href={`/reader/${encodeURIComponent(duplicateNotice.existingBook.id)}`}
                onClick={(e) => {
                  if (onOpenBook) {
                    e.preventDefault();
                    onOpenBook(duplicateNotice.existingBook.id);
                  }
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3.5 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Open existing
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                const pendingFile = duplicateNotice.file;
                setDuplicateNotice(null);
                void handleFileProcess(pendingFile, true);
              }}
              className="inline-flex min-h-[36px] items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Keep separate copy
            </button>

            <button
              type="button"
              onClick={() => setDuplicateNotice(null)}
              aria-label="Dismiss duplicate notice"
              className="p-1 text-[var(--muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {uploadError && (
        <div className="flex items-center justify-between rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-xs font-medium text-[var(--danger-text)]">
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {showTrash ? (
        trash.length === 0 ? (
          <div className="shadow-classic-card rounded-[16px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--muted)]">
            Trash is empty.
          </div>
        ) : (
          <ul className="space-y-3">
            {trash.map((book) => (
              <li
                key={book.id}
                className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div>
                  <p className="font-serif text-base font-semibold text-[var(--text)]">{book.title}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {book.author} ·{" "}
                    {book.id.startsWith("demo-") ? "Sample book" : formatBytes(book.sizeBytes)} ·
                    Deleted {book.deletedAt}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestoreFromTrash(book)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete({ mode: "permanent", book })}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 text-xs font-semibold text-[var(--danger-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete forever
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {/* Search + Sort + View Switcher */}
          <div className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, author, or tag..."
                className="min-h-[40px] w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] py-2 pl-10 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <select
              aria-label="Sort books"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="min-h-[40px] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="recent">Sort: Recent</option>
              <option value="title">Sort: Title</option>
              <option value="author">Sort: Author</option>
              <option value="size">Sort: Size</option>
            </select>

            <div className="flex items-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-1">
              {[
                { id: "shelf" as const, label: "Shelf", icon: LibraryIcon },
                { id: "grid" as const, label: "Grid", icon: LayoutGrid },
              ].map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setView(v.id)}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-xs font-semibold ${
                      view === v.id
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status + File Format Filters + Collections */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-1 sm:gap-1.5">
                {(["all", "reading", "finished", "unread", "favourites"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStatusFilter(f)}
                    className={`min-h-[32px] sm:min-h-[36px] rounded-full border px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-semibold capitalize ${
                      statusFilter === f
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="Filter by format"
                className="flex flex-wrap items-center gap-1 rounded-[14px] sm:rounded-full border border-[var(--border)] bg-[var(--surface)] p-1"
              >
                {(
                  [
                    { id: "all", label: "All Types" },
                    { id: "pdf", label: "PDF" },
                    { id: "epub", label: "EPUB" },
                    { id: "txt", label: "TXT" },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormatFilter(fmt.id)}
                    aria-pressed={formatFilter === fmt.id}
                    className={`min-h-[28px] rounded-full px-3 text-xs font-semibold transition-colors ${
                      formatFilter === fmt.id
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            {showCollections && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-[var(--muted)]">Collection:</span>
                {collections.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCollectionFilter(c)}
                    className={`min-h-[32px] rounded-[8px] border px-3 font-medium ${
                      collectionFilter === c
                        ? "border-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent)]"
                        : "border-transparent text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          {view === "shelf" ? (
            <BookshelfSpines
              books={filteredBooks}
              view="shelf"
              isGuest={false}
              onDelete={handleSoftDelete}
              onOpenBook={onOpenBook}
              onToggleFavourite={handleToggleFavourite}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {filteredBooks.map((book) => (
                <article
                  key={book.id}
                  className="hover-lift shadow-classic-card flex flex-col justify-between gap-2 rounded-[12px] sm:rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-2 sm:p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate rounded-[5px] border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--accent)]">
                        {book.format}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleFavourite(book.id)}
                        aria-label="Toggle favourite"
                        className="shrink-0 text-[var(--accent)]"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${book.favourite ? "fill-[var(--accent)]" : ""}`}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>

                    <Link
                      href={`/reader/${book.id}`}
                      onClick={(e) => {
                        if (onOpenBook) {
                          e.preventDefault();
                          onOpenBook(book.id);
                        }
                      }}
                      className="mt-2 block"
                    >
                      <BookCoverPreview
                        title={book.title}
                        author={book.author}
                        format={book.format}
                        coverDataUrl={book.coverDataUrl}
                      />
                    </Link>

                    <Link
                      href={`/reader/${book.id}`}
                      onClick={(e) => {
                        if (onOpenBook) {
                          e.preventDefault();
                          onOpenBook(book.id);
                        }
                      }}
                      title={book.title}
                      className="mt-2 line-clamp-2 font-serif text-[13px] font-semibold leading-snug text-[var(--text)] hover:text-[var(--accent)]"
                    >
                      {book.title}
                    </Link>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">
                      {book.author} ·{" "}
                      {book.id.startsWith("demo-") ? "Sample book" : formatBytes(book.sizeBytes)}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-[var(--muted)]">
                      {book.progressPercent ?? 0}%
                      {showHighlights ? ` · ${book.highlightsCount} notes` : ""}
                    </p>
                  </div>

                  <div className="space-y-1.5 border-t border-[var(--border)] pt-2">
                    <Link
                      href={`/reader/${book.id}`}
                      onClick={(e) => {
                        if (onOpenBook) {
                          e.preventDefault();
                          onOpenBook(book.id);
                        }
                      }}
                      className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-[7px] bg-[var(--accent)] px-2 text-[11px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      <BookOpen className="h-3 w-3 shrink-0" />
                      <span>Open</span>
                    </Link>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(book)}
                        aria-label="Edit details"
                        title="Edit details"
                        className="inline-flex h-7 w-full items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadBook(book)}
                        aria-label="Download"
                        title="Download"
                        className="inline-flex h-7 w-full items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSoftDelete(book)}
                        aria-label="Delete"
                        title="Delete"
                        className="inline-flex h-7 w-full items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--danger-text)] hover:border-[var(--danger-border)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Undo Delete Toast */}
      {undoBook && (
        <div className="shadow-classic-hero fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 sm:max-w-sm z-50 flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text)]">
          <span className="min-w-0 truncate">Moved &ldquo;{undoBook.title}&rdquo; to Trash.</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="font-semibold text-[var(--accent)] underline"
          >
            Undo
          </button>
          <button type="button" onClick={() => setUndoBook(null)}>
            <X className="h-3.5 w-3.5 text-[var(--muted)]" />
          </button>
        </div>
      )}

      {/* Edit Book Details Modal */}
      {editingBook && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
        >
          <div className="shadow-classic-hero w-full max-w-sm space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
            <h2 className="font-serif text-xl font-semibold text-[var(--text)]">
              Edit Book Details
            </h2>
            <label className="block text-xs font-semibold text-[var(--muted)]">
              Title
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1.5 w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--muted)]">
              Author
              <input
                type="text"
                value={editAuthor}
                onChange={(e) => setEditAuthor(e.target.value)}
                className="mt-1.5 w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--muted)]">
              Collection
              <input
                type="text"
                value={editCollection}
                onChange={(e) => setEditCollection(e.target.value)}
                className="mt-1.5 w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="min-h-[40px] rounded-[10px] border border-[var(--border)] px-4 text-xs font-semibold text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEditDetails}
                className="min-h-[40px] rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)]"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.mode === "permanent"
            ? "Delete book permanently?"
            : "Move book to Trash?"
        }
        description={
          pendingDelete?.mode === "permanent"
            ? `Permanently delete "${pendingDelete.book.title}" and remove its local file? This cannot be undone.`
            : pendingDelete
              ? `Move "${pendingDelete.book.title}" to Trash? You can restore it anytime later.`
              : ""
        }
        confirmLabel={pendingDelete?.mode === "permanent" ? "Delete forever" : "Move to Trash"}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          void confirmPendingDelete();
        }}
      />
    </main>
  );
}
