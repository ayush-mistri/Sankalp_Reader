"use client";

import Link from "next/link";
import { Search, BookOpen, LogIn } from "lucide-react";
import { useState } from "react";
import { SankalpLogo } from "@/components/SankalpLogo";
import { allowHomeNavigation } from "@/components/landing/LandingAuthRedirect";

export function DashboardHeader() {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <header className="sticky top-0 z-40 border-b border-[#C2E2CC] bg-[#FFFFFF]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-7 lg:px-10">
        {/* Left: Brand */}
        <Link
          href="/"
          onClick={allowHomeNavigation}
          className="flex min-w-0 items-center gap-2.5 text-[#0F3D2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14804A]"
        >
          <SankalpLogo size={34} />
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
