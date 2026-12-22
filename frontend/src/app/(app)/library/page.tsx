"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  LayoutGrid,
  Library as LibraryIcon,
  LogOut,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { ChangeEvent, DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SankalpLogo } from "@/components/SankalpLogo";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { BookshelfSpines, type LibraryBook } from "@/components/library/BookshelfSpines";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { clearAllLocalUserData } from "@/lib/localBookStore";
import { useScrollLock } from "@/lib/useScrollLock";
import { apiFetch, refreshSession, setAccessToken } from "@/lib/api";
import { computeFileSha256 } from "@/lib/localBookStore";
import type {
  BookItem,
  RequestUploadUrlResponse,
  UserProfile,
} from "@/lib/types";

const DEMO_BOOKS: LibraryBook[] = [
  {
    id: "demo-1",
    title: "How to Take Smart Notes",
    author: "Sönke Ahrens",
    format: "pdf",
    originalFileName: "smart-notes.pdf",
    sizeBytes: 3_420_000,
    createdAtUtc: "2026-11-28T10:00:00Z",
    status: "reading",
    progressPercent: 64,
  },
  {
    id: "demo-2",
    title: "Meditations",
    author: "Marcus Aurelius",
    format: "epub",
    originalFileName: "meditations.epub",
    sizeBytes: 1_180_000,
    createdAtUtc: "2026-11-24T10:00:00Z",
    status: "reading",
    progressPercent: 32,
  },
  {
    id: "demo-3",
    title: "The Art of Doing Science and Engineering",
    author: "Richard Hamming",
    format: "pdf",
    originalFileName: "hamming.pdf",
    sizeBytes: 4_850_000,
    createdAtUtc: "2026-11-15T10:00:00Z",
    status: "unread",
    progressPercent: 0,
  },
  {
    id: "demo-4",
    title: "Letters from a Stoic",
    author: "Seneca",
    format: "txt",
    originalFileName: "seneca-letters.txt",
    sizeBytes: 420_500,
    createdAtUtc: "2026-11-05T10:00:00Z",
    status: "finished",
    progressPercent: 100,
  },
  {
    id: "demo-5",
    title: "Thinking in Systems",
    author: "Donella Meadows",
    format: "pdf",
    originalFileName: "thinking-in-systems.pdf",
    sizeBytes: 2_910_000,
    createdAtUtc: "2026-11-20T10:00:00Z",
    status: "reading",
    progressPercent: 48,
  },
];

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".epub")) return "application/epub+zip";
  if (lower.endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

export default function LibraryPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"shelf" | "grid">("shelf");
  const [filter, setFilter] = useState<"all" | "reading" | "unread" | "finished">("all");
  const [formatFilter, setFormatFilter] = useState<"all" | "pdf" | "epub" | "txt">("all");
  const [query, setQuery] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    file: File;
    existingBook: LibraryBook;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LibraryBook | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);
  useScrollLock(Boolean(authPromptReason));
  const [undoItem, setUndoItem] = useState<LibraryBook | null>(null);

  const loadData = useCallback(async () => {
    const [profile, bookList] = await Promise.all([
      apiFetch<UserProfile>("/api/auth/me"),
      apiFetch<BookItem[]>("/api/books"),
    ]);
    setUser(profile);
    setBooks(bookList.map((b) => ({ ...b, status: "unread", progressPercent: 0 })));
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      const session = await refreshSession();
      if (!active) return;

      if (!session) {
        setUser(null);
        setBooks([]);
        setLoading(false);
        return;
      }

      setUser(session.user);
      try {
        const bookList = await apiFetch<BookItem[]>("/api/books");
        if (active) {
          setBooks(bookList.map((b) => ({ ...b, status: "unread", progressPercent: 0 })));
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load library.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    init();
    return () => {
      active = false;
    };
  }, []);

  const isGuest = !user;
  const sourceBooks = isGuest ? DEMO_BOOKS : books;

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceBooks.filter((b) => {
      if (filter !== "all" && (b.status ?? "unread") !== filter) return false;
      if (formatFilter !== "all" && b.format.toLowerCase() !== formatFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.author && b.author.toLowerCase().includes(q))
      );
    });
  }, [sourceBooks, filter, formatFilter, query]);

  async function processFileUpload(file: File, allowDuplicate = false) {
    if (!user) {
      setAuthPromptReason("Sign in or create a free account to upload and keep your books.");
      return;
    }

    setError(null);
    setDuplicatePrompt(null);

    if (!allowDuplicate) {
      const normalized = file.name.trim().toLowerCase();
      const localMatch = books.find(
        (b) => b.originalFileName.trim().toLowerCase() === normalized && b.sizeBytes === file.size
      );
      if (localMatch) {
        setDuplicatePrompt({ file, existingBook: localMatch });
        return;
      }
    }

    setUploading(true);
    setUploadStatus(`Checking "${file.name}"...`);

    try {
      const mimeType = inferMimeType(file);
      const contentHash = await computeFileSha256(file);
      setUploadStatus(`Preparing "${file.name}"...`);
      const { bookId, uploadUrl } = await apiFetch<RequestUploadUrlResponse>(
        "/api/books/upload-url",
        {
          method: "POST",
          body: JSON.stringify({
            fileName: file.name,
            mimeType,
            sizeBytes: file.size,
            contentHash,
            allowDuplicate,
          }),
        }
      );

      setUploadStatus("Uploading to private vault...");
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": mimeType },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error(`Upload failed (HTTP ${putRes.status}).`);
      }

      setUploadStatus("Finishing up...");
      await apiFetch<BookItem>(`/api/books/${bookId}/confirm`, {
        method: "POST",
        body: JSON.stringify({ contentHash }),
      });

      await loadData();
      setUploadStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
      setUploadStatus(null);
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) processFileUpload(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFileUpload(file);
  }

  function handleDeleteBook(book: LibraryBook) {
    if (!user) {
      setAuthPromptReason("Sign in to manage your personal library.");
      return;
    }
    setPendingDelete(book);
  }

  async function confirmDeleteBook() {
    if (!pendingDelete) return;
    const book = pendingDelete;
    setPendingDelete(null);
    setError(null);
    try {
      await apiFetch<void>(`/api/books/${book.id}`, { method: "DELETE" });
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      setUndoItem(book);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete book.");
    }
  }

  async function handleLogout() {
    try {
      await apiFetch<void>("/api/auth/logout", { method: "POST" }, false);
    } finally {
      setAccessToken(null);
      setUser(null);
      setBooks([]);
      clearAllLocalUserData();
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.removeItem("sr_initial_redirect_done");
        } catch {
          // Ignore storage errors
        }
        window.location.assign("/");
      }
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 space-y-6">
        <div className="h-12 w-48 animate-pulse rounded-[12px] bg-[var(--border)]" />
        <div className="h-16 w-full animate-pulse rounded-[12px] bg-[var(--border)]" />
        <div className="h-64 w-full animate-pulse rounded-[14px] bg-[var(--border)]" />
      </main>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="min-h-[44px] inline-flex items-center">
              <SankalpLogo />
            </Link>
            {isGuest && (
              <span className="hidden sm:inline-block rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--muted)]">
                Sample Desk
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeSwitcher />

            {user ? (
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                aria-label="Sign out"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:opacity-90"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8 space-y-6">
        {isGuest && (
          <div className="flex flex-col gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between shadow-[var(--shadow-paper)]">
            <div>
              <p className="font-serif text-base font-semibold text-[var(--text)]">
                Explore the Reading Desk freely
              </p>
              <p className="text-xs text-[var(--muted)]">
                Tap any book spine to preview its cover and open the reader with Silk Ribbon auto-resume. Sign in only when you want to sync uploaded files.
              </p>
            </div>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:opacity-90"
            >
              Claim Free 100 MB Vault
            </Link>
          </div>
        )}

        {/* Controls Bar */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-3 min-h-[44px]">
            <Search className="h-4 w-4 text-[var(--muted)] shrink-0" strokeWidth={1.75} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your books by title or author..."
              aria-label="Search books"
              className="w-full bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* View toggle */}
            <div
              role="group"
              aria-label="Library view"
              className="inline-flex items-center rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-1"
            >
              {[
                { id: "shelf" as const, label: "Shelf", icon: LibraryIcon },
                { id: "grid" as const, label: "Grid", icon: LayoutGrid },
              ].map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.epub,.txt,application/pdf,application/epub+zip,text/plain"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() =>
                user
                  ? fileInputRef.current?.click()
                  : setAuthPromptReason("Sign in or create a free account to upload your books.")
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] shadow-[var(--shadow-paper)] hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>{uploading ? uploadStatus || "Uploading..." : "Add Book"}</span>
            </button>
          </div>
        </section>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter books">
            {(["all", "reading", "unread", "finished"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`min-h-[36px] rounded-full border px-3.5 text-xs font-medium capitalize transition-colors ${
                  filter === f
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]"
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

        {isDragging && (
          <div className="flex items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] p-8 text-sm font-medium text-[var(--accent)]">
            <Upload className="h-5 w-5" strokeWidth={1.75} />
            Drop your PDF, EPUB, or TXT file here to upload
          </div>
        )}

        {duplicatePrompt && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--eyebrow)]/55 bg-[var(--surface)] px-4 py-3 text-xs shadow-[var(--shadow-paper)]"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)]">
                &ldquo;{duplicatePrompt.existingBook.title}&rdquo; is already in your library
              </p>
              <p className="text-[var(--muted)]">
                Duplicate upload was skipped so your highlights and storage stay clean.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/reader/${encodeURIComponent(duplicatePrompt.existingBook.id)}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] bg-[var(--accent)] px-3.5 font-semibold text-[var(--accent-fg)]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Open existing
              </Link>
              <button
                type="button"
                onClick={() => {
                  const file = duplicatePrompt.file;
                  setDuplicatePrompt(null);
                  void processFileUpload(file, true);
                }}
                className="inline-flex min-h-[36px] items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Keep separate copy
              </button>
              <button
                type="button"
                onClick={() => setDuplicatePrompt(null)}
                aria-label="Dismiss duplicate notice"
                className="p-1 text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-[12px] border border-[#E88A8A] bg-[var(--surface)] px-4 py-3 text-sm text-[#C85A5A]">
            {error}
          </p>
        )}

        {filteredBooks.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
            <p className="font-serif text-lg font-semibold text-[var(--text)]">
              Nothing matches that filter yet
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Drop a PDF, EPUB, or TXT file anywhere on this desk to add it.
            </p>
          </div>
        ) : (
          <BookshelfSpines
            books={filteredBooks}
            view={view}
            isGuest={isGuest}
            onDelete={handleDeleteBook}
          />
        )}
      </main>

      {undoItem && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs shadow-[var(--shadow-lift)]"
        >
          <span className="min-w-0 truncate">Moved &ldquo;{undoItem.title}&rdquo; to trash.</span>
          <button
            type="button"
            onClick={() => setUndoItem(null)}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {authPromptReason && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setAuthPromptReason(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/45 px-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm cursor-default rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lift)]"
          >
            <h2 className="font-serif text-xl font-semibold text-[var(--text)]">
              Sign in to continue
            </h2>
            <p className="mt-2 text-sm text-[var(--muted)]">{authPromptReason}</p>

            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/login"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg)] px-4 text-sm font-semibold text-[var(--text)]"
              >
                Create free account
              </Link>
              <button
                type="button"
                onClick={() => setAuthPromptReason(null)}
                className="min-h-[44px] w-full text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                Keep exploring as guest
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete book?"
        description={
          pendingDelete
            ? `Move "${pendingDelete.title}" to Trash? You can restore it from Trash later.`
            : ""
        }
        confirmLabel="Delete book"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          void confirmDeleteBook();
        }}
      />
      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign out?"
        description="Are you sure you want to sign out of your Sankalp Reader account?"
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          void handleLogout();
        }}
      />
    </div>
  );
}
