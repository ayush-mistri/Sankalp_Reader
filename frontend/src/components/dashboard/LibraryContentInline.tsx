"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Folder,
  FolderPlus,
  Library as LibraryIcon,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ChangeEvent, DragEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BookFrontCover } from "@/components/library/BookFrontCover";
import {
  BookshelfSpines,
  type LibraryBook,
} from "@/components/library/BookshelfSpines";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ApiError, apiFetch, formatBytes, updateAuthUser } from "@/lib/api";
import type { BookItem, RequestUploadUrlResponse } from "@/lib/types";
import {
  copyBookToFolder,
  createLibraryFolder,
  deleteLibraryFolder,
  getBookBlob,
  getFoldersSnapshot,
  getLibrarySnapshot,
  getServerFoldersSnapshot,
  getServerLibrarySnapshot,
  moveBookToFolder,
  permanentlyDeleteBook,
  removeBookFromFolder,
  renameLibraryFolder,
  restoreBookFromTrash,
  saveBookBlob,
  softDeleteBook,
  subscribeFolders,
  subscribeLibrary,
  syncCloudBooksToStore,
  toggleBookFavourite,
  updateBookMetadata,
  type LibraryFolder,
  type StoredLibraryBook,
} from "@/lib/localBookStore";
import { useAuthSession } from "@/lib/useAuthSession";
import { useScrollLock } from "@/lib/useScrollLock";

export function LibraryContentInline({
  onOpenBook,
  onOpenAuth,
}: {
  onOpenBook?: (bookId: string) => void;
  onOpenAuth?: (mode: "login" | "register", notice?: string) => void;
}) {
  const { user } = useAuthSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { books, trash } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const folders = useSyncExternalStore(
    subscribeFolders,
    getFoldersSnapshot,
    getServerFoldersSnapshot
  );
  const [showTrash, setShowTrash] = useState(false);

  const [view, setView] = useState<"shelf" | "folders">("shelf");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState("");
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [draggingBookId, setDraggingBookId] = useState<string | null>(null);
  const [folderActionBook, setFolderActionBook] = useState<{
    book: StoredLibraryBook;
    mode: "copy" | "move";
  } | null>(null);
  useScrollLock(Boolean(folderActionBook));
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [uploadTargetFolderId, setUploadTargetFolderId] = useState<string | null>(null);
  const [uploadNewFolderName, setUploadNewFolderName] = useState("");
  useScrollLock(Boolean(pendingUploadFile));
  const [pendingDeleteFolder, setPendingDeleteFolder] = useState<LibraryFolder | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "favourites">("all");
  const [formatFilter, setFormatFilter] = useState<"all" | "pdf" | "epub" | "txt">("all");

  const [isDragging, setIsDragging] = useState(false);
  const [uploadingTitle, setUploadingTitle] = useState<string | null>(null);
  const [recentUpload, setRecentUpload] = useState<StoredLibraryBook | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<{
    file: File;
    existingBook: StoredLibraryBook;
    inTrash: boolean;
    targetFolderId: string | null;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [undoBook, setUndoBook] = useState<StoredLibraryBook | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    mode: "soft" | "permanent";
    book: LibraryBook | StoredLibraryBook;
  } | null>(null);
  const [editingBook, setEditingBook] = useState<StoredLibraryBook | null>(null);
  useScrollLock(Boolean(editingBook));
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editCollection, setEditCollection] = useState("");

  const maxFileBytes =
    user?.plan?.toLowerCase() === "premium" || user?.isAdmin
      ? 0
      : user
        ? user.maxFileSizeBytes
        : 25 * 1024 * 1024;

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books
      .filter((b) => {
        if (formatFilter !== "all" && b.format !== formatFilter) return false;
        if (statusFilter === "favourites" && !b.favourite) return false;
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          (b.author ?? "").toLowerCase().includes(q) ||
          b.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime());
  }, [books, searchQuery, statusFilter, formatFilter]);

  const shelfBooks = useMemo(() => {
    const validFolderIds = new Set(folders.map((f) => f.id));
    return filteredBooks.filter(
      (b) => !(b.folders ?? []).some((fid) => validFolderIds.has(fid))
    );
  }, [filteredBooks, folders]);

  async function handleFileProcess(
    file: File,
    allowDuplicate = false,
    targetFolderId: string | null = null
  ) {
    setUploadError(null);
    setRecentUpload(null);
    setDuplicateNotice(null);
    if (!user) {
      const msg = "Sign in to upload books to your private cloud vault and start your 7-day free trial.";
      if (onOpenAuth) {
        onOpenAuth("login", msg);
      } else {
        setUploadError(msg);
      }
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "epub" && ext !== "txt") {
      setUploadError("Unsupported file type. Please choose a PDF, EPUB, or TXT file.");
      return;
    }
    if (maxFileBytes > 0 && file.size > maxFileBytes) {
      const mbLimit = Math.round(maxFileBytes / (1024 * 1024));
      setUploadError(`File exceeds your ${mbLimit} MB per-file limit.`);
      return;
    }

    setUploadingTitle(file.name);
    try {
      const mimeType =
        file.type ||
        (ext === "pdf"
          ? "application/pdf"
          : ext === "epub"
          ? "application/epub+zip"
          : "text/plain");
      const { bookId, uploadUrl } = await apiFetch<RequestUploadUrlResponse>(
        "/api/books/upload-url",
        {
          method: "POST",
          body: JSON.stringify({
            fileName: file.name,
            mimeType,
            sizeBytes: file.size,
            allowDuplicate,
          }),
        }
      );

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": mimeType },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Upload failed (HTTP ${putRes.status}).`);
      }

      const confirmed = await apiFetch<BookItem>(`/api/books/${bookId}/confirm`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await saveBookBlob(confirmed.id || bookId, file).catch(() => {});

      const cloudBooks = await apiFetch<BookItem[]>("/api/books");
      syncCloudBooksToStore(cloudBooks);
      if (targetFolderId) {
        copyBookToFolder(confirmed.id || bookId, targetFolderId);
      }
      updateAuthUser({ usedStorageBytes: (user.usedStorageBytes ?? 0) + confirmed.sizeBytes });
      const syncedEntry = getLibrarySnapshot().books.find((b) => b.id === (confirmed.id || bookId));
      if (syncedEntry) {
        setRecentUpload(syncedEntry);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const lowerName = file.name.toLowerCase();
        const inActive = books.find((b) => b.originalFileName.toLowerCase() === lowerName);
        const inTrash = trash.find((b) => b.originalFileName.toLowerCase() === lowerName);
        const apiExisting = err.payload?.existingBook as BookItem | undefined;
        const resolvedExisting =
          inActive ??
          inTrash ??
          (apiExisting
            ? {
                ...apiExisting,
                progressPercent: 0,
                status: "unread" as const,
                collection: "My Books",
                tags: [],
                favourite: false,
                lastRead: "Uploaded",
                highlightsCount: 0,
              }
            : undefined);
        if (resolvedExisting) {
          setDuplicateNotice({
            file,
            existingBook: resolvedExisting,
            inTrash: Boolean(inTrash),
            targetFolderId,
          });
          return;
        }
      }
      setUploadError(
        err instanceof Error ? err.message : "Could not upload this book to your vault."
      );
    } finally {
      setUploadingTitle(null);
    }
  }

  function queueUploadWithDestination(file: File) {
    setUploadError(null);
    setRecentUpload(null);
    setDuplicateNotice(null);
    if (!user) {
      const msg = "Sign in to upload books to your private cloud vault and start your 7-day free trial.";
      if (onOpenAuth) {
        onOpenAuth("login", msg);
      } else {
        setUploadError(msg);
      }
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "epub" && ext !== "txt") {
      setUploadError("Unsupported file type. Please choose a PDF, EPUB, or TXT file.");
      return;
    }
    if (maxFileBytes > 0 && file.size > maxFileBytes) {
      const mbLimit = Math.round(maxFileBytes / (1024 * 1024));
      setUploadError(`File exceeds your ${mbLimit} MB per-file limit.`);
      return;
    }
    setUploadTargetFolderId(view === "folders" && activeFolderId ? activeFolderId : null);
    setUploadNewFolderName("");
    setPendingUploadFile(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) queueUploadWithDestination(file);
  }

  function handleDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) queueUploadWithDestination(file);
  }

  function handleSoftDelete(book: LibraryBook) {
    setPendingDelete({ mode: "soft", book });
  }

  async function confirmPendingDelete() {
    if (!pendingDelete) return;
    const { mode, book } = pendingDelete;
    setPendingDelete(null);
    if (mode === "permanent") {
      if (!book.id.startsWith("local-") && !book.id.startsWith("demo-")) {
        try {
          await apiFetch<void>(`/api/books/${book.id}/permanent`, { method: "DELETE" });
          if (user) {
            updateAuthUser({
              usedStorageBytes: Math.max(0, (user.usedStorageBytes ?? 0) - book.sizeBytes),
            });
          }
        } catch {
          // Ignore backend delete error if already removed
        }
      }
      await permanentlyDeleteBook(book.id);
      return;
    }
    const trashed = softDeleteBook(book.id);
    if (!trashed) return;
    setUndoBook(trashed);
    if (recentUpload?.id === book.id) setRecentUpload(null);
    if (!book.id.startsWith("local-") && !book.id.startsWith("demo-")) {
      apiFetch<void>(`/api/books/${book.id}`, { method: "DELETE" }).catch(() => {});
    }
  }

  function handleUndoDelete() {
    if (!undoBook) return;
    const targetId = undoBook.id;
    restoreBookFromTrash(targetId);
    setUndoBook(null);
    if (!targetId.startsWith("local-") && !targetId.startsWith("demo-")) {
      apiFetch(`/api/books/${targetId}/restore`, { method: "POST" }).catch(() => {});
    }
  }

  function handleRestoreFromTrash(book: StoredLibraryBook) {
    restoreBookFromTrash(book.id);
    if (!book.id.startsWith("local-") && !book.id.startsWith("demo-")) {
      apiFetch(`/api/books/${book.id}/restore`, { method: "POST" }).catch(() => {});
    }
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
            onClick={() => {
              if (!user) {
                const msg =
                  "Sign in to upload books to your private cloud vault and start your 7-day free trial.";
                if (onOpenAuth) {
                  onOpenAuth("login", msg);
                } else {
                  setUploadError(msg);
                }
                return;
              }
              fileInputRef.current?.click();
            }}
            className="shadow-classic-card inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Upload className="h-4 w-4" strokeWidth={1.75} />
            Upload Book
          </button>
        </div>
      </div>

      {/* Featured Study Shelf Summary */}
      {!showTrash && (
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
              Library Summary
            </p>
            <p className="mt-0.5 font-serif text-[15px] sm:text-base font-semibold text-[var(--text)]">
              {books.length} active titles · {books.filter((b) => b.favourite).length} favourites
            </p>
            <p className="text-xs text-[var(--muted)]">
              Organized across 3D shelf and folder views.
            </p>
          </div>
        </div>
      )}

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
                const folderId = duplicateNotice.targetFolderId;
                setDuplicateNotice(null);
                void handleFileProcess(pendingFile, true, folderId);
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
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {trash.map((book) => {
              const progress = book.progressPercent ?? 0;
              return (
                <li
                  key={book.id}
                  className="shadow-classic-card flex items-center justify-between gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="w-16 shrink-0 overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] shadow-sm">
                      <BookFrontCover
                        title={book.title}
                        author={book.author}
                        format={book.format}
                        coverDataUrl={book.coverDataUrl}
                        compact
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-sm font-semibold text-[var(--text)]">
                        {book.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--muted)]">
                        <span className="font-mono text-[10px] font-semibold text-[var(--text)]">
                          {progress > 0 ? `${progress}%` : "Unread"}
                        </span>
                        {book.currentPage && book.totalPages ? (
                          <span className="font-mono text-[10px]">
                            · p.{book.currentPage}/{book.totalPages}
                          </span>
                        ) : null}
                        <span className="text-[10px]">
                          · {book.id.startsWith("demo-") ? "Sample" : formatBytes(book.sizeBytes)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRestoreFromTrash(book)}
                      title="Restore book"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-[8px] bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ mode: "permanent", book })}
                      aria-label={`Delete ${book.title} forever`}
                      title="Delete forever"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : (
        <>
          {/* Search + View Switcher */}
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

            <div className="flex items-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-1">
              {[
                { id: "shelf" as const, label: "Shelf", icon: LibraryIcon },
                { id: "folders" as const, label: "Folders", icon: Folder },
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
                {(["all", "favourites"] as const).map((f) => (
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
          </div>

          {view === "shelf" ? (
            <BookshelfSpines
              books={shelfBooks}
              view="shelf"
              isGuest={false}
              onDelete={handleSoftDelete}
              onOpenBook={onOpenBook}
              onToggleFavourite={handleToggleFavourite}
              onMoveToFolder={(book) =>
                setFolderActionBook({ book: book as StoredLibraryBook, mode: "copy" })
              }
            />
          ) : activeFolderId ? (
            <div className="shadow-classic-card rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
              {/* Folder Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFolderId(null);
                      setRenamingFolderId(null);
                    }}
                    aria-label="Back to folders"
                    title="Back to folders"
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <ArrowLeft className="h-4 w-4 text-[var(--accent)]" />
                  </button>
                  {renamingFolderId === activeFolderId ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        renameLibraryFolder(activeFolderId, renameFolderValue);
                        setRenamingFolderId(null);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameFolderValue}
                        onChange={(e) => setRenameFolderValue(e.target.value)}
                        className="h-8 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="h-8 rounded-[8px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingFolderId(null)}
                        className="h-8 rounded-[8px] border border-[var(--border)] px-2.5 text-xs text-[var(--muted)]"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-serif text-base font-semibold text-[var(--text)]">
                      <Folder className="h-4 w-4 text-[var(--accent)]" />
                      {folders.find((f) => f.id === activeFolderId)?.name ?? "Folder"}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const current = folders.find((f) => f.id === activeFolderId);
                      setRenameFolderValue(current?.name ?? "");
                      setRenamingFolderId(activeFolderId);
                    }}
                    aria-label="Rename folder"
                    title="Rename folder"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Rename</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = folders.find((f) => f.id === activeFolderId);
                      if (target) setPendingDeleteFolder(target);
                    }}
                    aria-label="Delete folder"
                    title="Delete folder"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 sm:px-3 text-xs font-semibold text-[var(--danger-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Delete Folder</span>
                  </button>
                </div>
              </div>

              {/* Folder Shelf inside the same card */}
              {(() => {
                const folderBooks = filteredBooks.filter((b) =>
                  b.folders?.includes(activeFolderId)
                );
                if (folderBooks.length === 0) {
                  return (
                    <div className="rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--surface-2)]/50 p-8 text-center">
                      <p className="font-serif text-base font-semibold text-[var(--text)]">
                        This folder is empty
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Upload a book here, or go back to drag or copy books into it.
                      </p>
                    </div>
                  );
                }
                return (
                  <BookshelfSpines
                    books={folderBooks}
                    view="shelf"
                    isGuest={false}
                    onDelete={(book) => removeBookFromFolder(book.id, activeFolderId)}
                    onOpenBook={onOpenBook}
                    onToggleFavourite={handleToggleFavourite}
                    onMoveToFolder={(book) =>
                      setFolderActionBook({ book: book as StoredLibraryBook, mode: "move" })
                    }
                  />
                );
              })()}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Folders Toolbar */}
              <div className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <span className="inline-flex items-center gap-2 font-serif text-base font-semibold text-[var(--text)]">
                  <Folder className="h-4 w-4 text-[var(--accent)]" />
                  Folders ({folders.length})
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {creatingFolder ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const created = createLibraryFolder(newFolderName);
                        if (created) {
                          setNewFolderName("");
                          setCreatingFolder(false);
                        }
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        placeholder="Folder name..."
                        className="h-8 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="h-8 rounded-[8px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
                      >
                        Create
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingFolder(false);
                          setNewFolderName("");
                        }}
                        className="h-8 rounded-[8px] border border-[var(--border)] px-2.5 text-xs text-[var(--muted)]"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCreatingFolder(true)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      New Folder
                    </button>
                  )}
                </div>
              </div>
                  {folders.length === 0 ? (
                    <div className="rounded-[16px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
                      <Folder className="mx-auto h-7 w-7 text-[var(--accent)]" />
                      <p className="mt-2 font-serif text-base font-semibold text-[var(--text)]">
                        No folders yet
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Create a folder to organize books by subject, exam, or topic. All books always stay on your main Shelf too.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCreatingFolder(true)}
                        className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                      >
                        <FolderPlus className="h-4 w-4" />
                        Create your first folder
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                      {folders.map((folder) => {
                        const count = books.filter((b) => b.folders?.includes(folder.id)).length;
                        const isOver = dragOverFolderId === folder.id;
                        return (
                          <div
                            key={folder.id}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOverFolderId(folder.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverFolderId === folder.id) setDragOverFolderId(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragOverFolderId(null);
                              const droppedBookId =
                                e.dataTransfer.getData("text/sankalp-book-id") || draggingBookId;
                              if (droppedBookId) {
                                copyBookToFolder(droppedBookId, folder.id);
                                setDraggingBookId(null);
                              }
                            }}
                            className={`hover-lift shadow-classic-card group flex items-center justify-between gap-2 rounded-[12px] border px-3 py-2.5 transition-all ${
                              isOver
                                ? "border-[var(--accent)] bg-[var(--surface-2)] ring-2 ring-[var(--accent)]/40"
                                : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setActiveFolderId(folder.id)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            >
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
                                <Folder className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-serif text-sm font-semibold text-[var(--text)]">
                                  {folder.name}
                                </p>
                                <p className="font-mono text-[10px] text-[var(--muted)] tabular-nums">
                                  {isOver
                                    ? "Drop book here"
                                    : `${count} ${count === 1 ? "book" : "books"}`}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDeleteFolder(folder);
                              }}
                              aria-label={`Delete folder ${folder.name}`}
                              title={`Delete folder ${folder.name}`}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-[var(--muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
            </div>
          )}
        </>
      )}

      {/* Upload Destination Folder Modal */}
      {pendingUploadFile && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingUploadFile(null)}
          className="backdrop-enter fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/60 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="dialog-enter shadow-classic-hero w-full max-w-md cursor-default space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                Upload Destination
              </p>
              <h2 className="mt-0.5 font-serif text-xl font-semibold text-[var(--text)]">
                Where do you want to store this book?
              </h2>
              <p className="mt-1 truncate text-xs text-[var(--muted)]">
                {pendingUploadFile.name} · {formatBytes(pendingUploadFile.size)}
              </p>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => setUploadTargetFolderId(null)}
                className={`flex w-full items-center justify-between rounded-[10px] border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                  uploadTargetFolderId === null
                    ? "border-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface-2)]/50 text-[var(--text)] hover:border-[var(--accent)]"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <LibraryIcon className="h-4 w-4" />
                  Main Shelf only (No folder)
                </span>
                {uploadTargetFolderId === null && <span>Selected</span>}
              </button>

              {folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setUploadTargetFolderId(folder.id)}
                  className={`flex w-full items-center justify-between rounded-[10px] border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                    uploadTargetFolderId === folder.id
                      ? "border-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--surface-2)]/50 text-[var(--text)] hover:border-[var(--accent)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Folder className="h-4 w-4 shrink-0" />
                    <span className="truncate">{folder.name}</span>
                  </span>
                  {uploadTargetFolderId === folder.id && <span>Selected</span>}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created = createLibraryFolder(uploadNewFolderName);
                if (created) {
                  setUploadTargetFolderId(created.id);
                  setUploadNewFolderName("");
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={uploadNewFolderName}
                onChange={(e) => setUploadNewFolderName(e.target.value)}
                placeholder="Or create new folder..."
                className="min-h-[38px] flex-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!uploadNewFolderName.trim()}
                className="min-h-[38px] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
              >
                + Create
              </button>
            </form>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingUploadFile(null)}
                className="min-h-[40px] rounded-[10px] border border-[var(--border)] px-4 text-xs font-semibold text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const file = pendingUploadFile;
                  let target = uploadTargetFolderId;
                  if (uploadNewFolderName.trim()) {
                    const created = createLibraryFolder(uploadNewFolderName);
                    if (created) {
                      target = created.id;
                    }
                  }
                  setPendingUploadFile(null);
                  setUploadNewFolderName("");
                  void handleFileProcess(file, false, target);
                }}
                className="min-h-[40px] rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                Upload Book
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copy / Move Book to Folder Modal */}
      {folderActionBook && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setFolderActionBook(null)}
          className="backdrop-enter fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/60 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="dialog-enter shadow-classic-hero w-full max-w-sm cursor-default space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
          >
            <div>
              <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                {folderActionBook.mode === "move" ? "Move or Copy to Folder" : "Copy to Folder"}
              </h2>
              <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                {folderActionBook.book.title}
              </p>
            </div>

            {folders.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                Create a folder first below to place this book in it.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {folders.map((folder) => {
                  const alreadyIn = folderActionBook.book.folders?.includes(folder.id);
                  return (
                    <div
                      key={folder.id}
                      className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-2 truncate font-semibold text-[var(--text)]">
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={alreadyIn}
                          onClick={() => {
                            copyBookToFolder(folderActionBook.book.id, folder.id);
                            setFolderActionBook(null);
                          }}
                          className="rounded-[7px] bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)] disabled:opacity-45"
                        >
                          {alreadyIn ? "Added" : "Copy"}
                        </button>
                        {folderActionBook.mode === "move" && activeFolderId && activeFolderId !== folder.id && (
                          <button
                            type="button"
                            onClick={() => {
                              moveBookToFolder(folderActionBook.book.id, folder.id, activeFolderId);
                              setFolderActionBook(null);
                            }}
                            className="rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                          >
                            Move
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created = createLibraryFolder(newFolderName);
                if (created) {
                  copyBookToFolder(folderActionBook.book.id, created.id);
                  setNewFolderName("");
                  setFolderActionBook(null);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name..."
                className="min-h-[36px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="min-h-[36px] rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
              >
                Create &amp; Copy
              </button>
            </form>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFolderActionBook(null)}
                className="min-h-[36px] rounded-[8px] border border-[var(--border)] px-3.5 text-xs font-semibold text-[var(--text)]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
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
          onClick={() => setEditingBook(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/60 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="shadow-classic-hero w-full max-w-sm cursor-default space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6"
          >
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
      <ConfirmDialog
        open={Boolean(pendingDeleteFolder)}
        title="Delete folder?"
        description={
          pendingDeleteFolder
            ? `Delete "${pendingDeleteFolder.name}"? Your books will remain safely on your main Shelf.`
            : ""
        }
        confirmLabel="Delete Folder"
        onCancel={() => setPendingDeleteFolder(null)}
        onConfirm={() => {
          if (pendingDeleteFolder) {
            deleteLibraryFolder(pendingDeleteFolder.id);
            setActiveFolderId(null);
            setPendingDeleteFolder(null);
          }
        }}
      />
    </main>
  );
}
