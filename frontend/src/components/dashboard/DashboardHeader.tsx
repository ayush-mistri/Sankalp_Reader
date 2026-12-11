"use client";

import Link from "next/link";
import { Search, BookOpen, LogIn } from "lucide-react";
import { useState } from "react";

export function DashboardHeader() {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <header className="sticky top-0 z-40 border-b border-[#C2E2CC] bg-[#FFFFFF]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-[85%] max-w-[1720px] items-center justify-between gap-4 max-[860px]:w-full max-[860px]:px-5">
        {/* Left: Brand */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#0F3D2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14804A]"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#083B25] text-[#43C284] shadow-sm">
            <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M5 7.5C5 6.67 5.67 6 6.5 6H14.5C15.33 6 16 6.67 16 7.5V25.5C14.8 24.7 13 24.5 11.5 24.5H6.5C5.67 24.5 5 23.83 5 23V7.5Z"
                stroke="#43C284"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M27 7.5C27 6.67 26.33 6 25.5 6H17.5C16.67 6 16 6.67 16 7.5V25.5C17.2 24.7 19 24.5 20.5 24.5H25.5C26.33 24.5 27 23.83 27 23V7.5Z"
                stroke="#43C284"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path d="M20.5 6V15.5L22.5 13.75L24.5 15.5V6" fill="#14804A" />
            </svg>
          </div>
          <div>
            <span className="font-serif text-lg font-semibold tracking-tight text-[#0F3D2A]">
              Sankalp Reader
            </span>
            <span className="block text-[11px] font-medium text-[#3F6B55]">
              Read & Remember
            </span>
          </div>
        </Link>

        {/* Center: Global Search Bar */}
        <div className="hidden md:flex flex-1 max-w-md mx-6">
          <div className="relative w-full">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3F6B55]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search books, highlights, notes (Ctrl+K)..."
              className="w-full rounded-[12px] border border-[#C2E2CC] bg-[#FFFFFF]/90 py-2 pl-10 pr-4 text-[14px] text-[#0F3D2A] placeholder-[#3F6B55]/70 shadow-inner focus:border-[#14804A] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>
        </div>

        {/* Right: Quick Actions / Auth */}
        <div className="flex items-center gap-3">
          <Link
            href="/library"
            className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[#C2E2CC] bg-[#FFFFFF]/90 px-3 text-[13px] font-semibold text-[#0F3D2A] hover:bg-[#EAF6EE] shadow-sm"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#14804A]" />
            Library
          </Link>

          <div className="h-5 w-[1px] bg-[#C2E2CC] hidden sm:block" />

          <Link
            href="/login"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[#083B25] px-3.5 text-[13px] font-semibold text-[#FFFFFF] hover:bg-[#062B1B] shadow-sm"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </Link>
        </div>
      </div>
    </header>
  );
}
