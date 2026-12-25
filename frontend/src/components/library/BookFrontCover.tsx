"use client";

import { BookOpen } from "lucide-react";

export const BOOK_SPINE_COLORS = [
  { bg: "#1E4633", text: "#F5F1E8" },
  { bg: "#552828", text: "#F5F1E8" },
  { bg: "#22364A", text: "#F5F1E8" },
  { bg: "#8F6B32", text: "#FAF7F0" },
  { bg: "#4D3423", text: "#F5F1E8" },
  { bg: "#294D40", text: "#F5F1E8" },
  { bg: "#373C39", text: "#F5F1E8" },
] as const;

export function getBookSpineAccent(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return BOOK_SPINE_COLORS[Math.abs(hash) % BOOK_SPINE_COLORS.length];
}

interface BookFrontCoverProps {
  title: string;
  author?: string | null;
  format: string;
  coverDataUrl?: string | null;
  compact?: boolean;
  className?: string;
}

export function BookFrontCover({
  title,
  author,
  format,
  coverDataUrl,
  compact = false,
  className = "",
}: BookFrontCoverProps) {
  if (coverDataUrl) {
    return (
      <img
        src={coverDataUrl}
        alt={`${title} cover`}
        className={`aspect-[3/4] h-full w-full object-cover object-top bg-[var(--surface-2)] ${className}`}
      />
    );
  }

  const accent = getBookSpineAccent(title);

  return (
    <div
      style={{ backgroundColor: accent.bg, color: accent.text }}
      className={`relative flex aspect-[3/4] w-full flex-col justify-between overflow-hidden text-left ${
        compact ? "rounded-[6px] border border-black/20 p-2" : "p-3.5"
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-[4px] border border-current/20 ${
          compact ? "inset-1" : "inset-2"
        }`}
      />
      <span
        className={`relative font-mono font-semibold uppercase tracking-wider opacity-80 ${
          compact ? "text-[8px]" : "text-[9px]"
        }`}
      >
        {format}
      </span>
      <div className="relative flex flex-1 items-center justify-center">
        <div
          className={`flex items-center justify-center rounded-full border border-current/25 bg-black/15 ${
            compact ? "h-7 w-7" : "h-12 w-12"
          }`}
        >
          <BookOpen
            className={compact ? "h-3.5 w-3.5 opacity-85" : "h-5 w-5 opacity-85"}
            strokeWidth={1.6}
          />
        </div>
      </div>
      {!compact && (
        <span className="relative truncate text-[10px] opacity-75">
          {author || "Personal Volume"}
        </span>
      )}
    </div>
  );
}
