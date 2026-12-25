"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { WoodBookcaseShelf, type LibraryBook } from "@/components/library/BookshelfSpines";
import { apiFetch } from "@/lib/api";
import {
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  INITIAL_DEMO_BOOKS,
  subscribeLibrary,
  syncCloudBooksToStore,
} from "@/lib/localBookStore";
import type { BookItem } from "@/lib/types";
import { useAuthSession } from "@/lib/useAuthSession";

const SHOWCASE_BOOKS: LibraryBook[] = INITIAL_DEMO_BOOKS.slice(0, 3).map((book) => ({
  ...book,
  status: "unread",
  progressPercent: 0,
  hasRibbon: false,
  ribbonMode: undefined,
  ribbonLabel: undefined,
}));

export function Shelf() {
  const { user, checked } = useAuthSession();
  const { books } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    apiFetch<BookItem[]>("/api/books")
      .then((cloudBooks) => {
        if (active) syncCloudBooksToStore(cloudBooks);
      })
      .catch(() => {
        // Ignore transient fetch errors on home page showcase
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const displayedBooks = useMemo(() => {
    if (!checked) return [];
    if (!user) return SHOWCASE_BOOKS;
    return [...books]
      .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))
      .slice(0, 5);
  }, [checked, user, books]);

  return (
    <section id="shelf" className="py-6 sm:py-10">
      <div className="mx-auto w-full max-w-[1440px] px-3.5 sm:px-7 lg:px-10">
        <div className="scroll-reveal shadow-classic-card rounded-[18px] sm:rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5 sm:mb-7">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
                  Interactive Bookcase
                </p>
                {checked && !user && (
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Demo Preview
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 sm:mt-2 font-serif text-[clamp(1.4rem,1.05rem+1.5vw,2.15rem)] font-semibold tracking-tight text-[var(--text)]">
                Your own 3D oak bookcase, in one quiet place
              </h2>
              <p className="mt-1.5 sm:mt-2 max-w-2xl text-[14px] sm:text-[15px] text-[var(--muted)]">
                {user
                  ? "Try it right here: click any angled spine to preview its cover and opening page, then open the book straight into the reader."
                  : "Preview how your 3D oak bookcase looks. Sign in to upload your own books and read them inside the reader."}
              </p>
            </div>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <span>Open Reading Desk</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <WoodBookcaseShelf
            books={displayedBooks}
            isGuest={!user}
            interactive={Boolean(user)}
            defaultPerRow={8}
            minShelves={1}
            caption={
              user && displayedBooks.length === 0
                ? "Your recent 5 books will appear here once you upload a book in Library."
                : !user
                  ? "Demo books for display only — sign in to upload and open your own books."
                  : "Click any spine above to open the quick page preview dialog."
            }
          />
        </div>
      </div>
    </section>
  );
}
