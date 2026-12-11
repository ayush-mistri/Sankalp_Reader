"use client";

import Link from "next/link";
import { useShelfRows } from "@/lib/useShelfRows";

const SPINES = [
  { title: "Deep Work", h: 164, front: "#204E3A", side: "#122E22", top: "#2D7A58", text: "#F2EFE9" },
  { title: "Notes", h: 128, front: "#5A3E2B", side: "#382519", top: "#8A6245", text: "#F2EFE9" },
  { title: "Physics", h: 154, front: "#2B3A42", side: "#1A2429", top: "#445A66", text: "#F2EFE9" },
  { title: "Poems", h: 118, front: "#CBB89D", side: "#9B8970", top: "#E5D8C5", text: "#18201C" },
  { title: "History", h: 170, front: "#4F2D2B", side: "#301A19", top: "#784643", text: "#F2EFE9" },
  { title: "Thesis", h: 144, front: "#2D5244", side: "#1A332A", top: "#3F7360", text: "#F2EFE9" },
  { title: "Novel", h: 158, front: "#3A3F3B", side: "#232624", top: "#5A625C", text: "#F2EFE9" },
  { title: "Maths", h: 132, front: "#B89352", side: "#876934", top: "#D4A359", text: "#101512" },
  { title: "Essays", h: 148, front: "#1D382B", side: "#102119", top: "#2D5743", text: "#F2EFE9" },
];

export function Shelf() {
  const { containerRef, rows } = useShelfRows(SPINES, {
    spineWidthMobile: 48,
    spineWidthDesktop: 48,
    gap: 12,
    defaultPerRow: 9,
  });

  return (
    <section id="shelf" className="py-10">
      <div className="scroll-reveal shadow-classic-card mx-auto w-[82%] max-w-[1600px] rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 max-[860px]:w-[calc(100%-32px)] max-[860px]:px-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
          Your Library
        </p>
        <h2 className="mt-2 font-serif text-[28px] sm:text-[34px] font-semibold tracking-tight text-[var(--text)]">
          Your own shelf, in one quiet place
        </h2>
        <p className="mt-2 max-w-2xl text-[15px] text-[var(--muted)]">
          Books, papers, and personal notes kept together across phone and laptop. Pick up
          exactly where you stopped.
        </p>

        <div ref={containerRef} className="mt-8 space-y-4">
          {rows.map((rowBooks, rowIdx) => (
            <div key={`landing-shelf-${rowIdx}`} className="pt-4">
              <div className="flex items-end justify-center gap-3 px-2">
                {rowBooks.map((book) => (
                  <Link
                    key={book.title}
                    href="/dashboard"
                    aria-label={`Open ${book.title} in Study Desk`}
                    className="book-spine relative block shrink-0 cursor-pointer shadow-[4px_8px_18px_rgba(0,0,0,0.42)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    style={{ height: `${book.h}px`, width: "48px" }}
                  >
                    <div
                      className="h-2.5 w-full"
                      style={{
                        backgroundColor: book.top,
                        transform: "skewX(-35deg) translateX(3px)",
                      }}
                    />
                    <div className="flex h-[calc(100%-10px)] w-full">
                      <div
                        className="flex flex-1 items-center justify-center rounded-bl-[4px] px-1"
                        style={{ backgroundColor: book.front, color: book.text }}
                      >
                        <span
                          className="font-serif text-[13px] font-semibold tracking-wide whitespace-nowrap"
                          style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                        >
                          {book.title}
                        </span>
                      </div>
                      <div className="w-2 rounded-br-[4px]" style={{ backgroundColor: book.side }} />
                    </div>
                  </Link>
                ))}
              </div>
              <div className="h-3.5 w-full rounded-full border-t border-[var(--shelf-ledge-border)] bg-[var(--shelf-ledge)] shadow-[0_6px_16px_rgba(0,0,0,0.38)]" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
