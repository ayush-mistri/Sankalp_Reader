"use client";

import Link from "next/link";
import {
  BarChart3,
  FileText,
  Home,
  Layers,
  Library,
  LogIn,
  LogOut,
  Upload,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { logoutSession } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";
import {
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  subscribeLibrary,
} from "@/lib/localBookStore";

export type DashboardTab =
  | "home"
  | "library"
  | "notes"
  | "flashcards"
  | "stats"
  | "import";

interface DashboardSidebarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onOpenAuth?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_ITEMS: { id: DashboardTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Overview", icon: Home },
  { id: "library", label: "Library", icon: Library },
  { id: "notes", label: "Notes", icon: FileText },
  { id: "flashcards", label: "Flashcards", icon: Layers },
  { id: "stats", label: "Stats", icon: BarChart3 },
  { id: "import", label: "Import", icon: Upload },
];

export function DashboardSidebar({
  activeTab,
  onSelectTab,
  onOpenAuth,
  mobileOpen = false,
  onCloseMobile,
}: DashboardSidebarProps) {
  const { user } = useAuthSession();
  const { books, trash } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const usedBytes =
    books.reduce((sum, b) => sum + b.sizeBytes, 0) +
    trash.reduce((sum, b) => sum + b.sizeBytes, 0);
  const usedMb = Math.round((usedBytes / (1024 * 1024)) * 10) / 10;
  const usedPct = Math.min(100, Math.max(1, Math.round((usedMb / 100) * 100)));

  function handlePick(tab: DashboardTab) {
    onSelectTab(tab);
    onCloseMobile?.();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <p className="px-3 pb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--sidebar-muted)]">
          Study Desk
        </p>

        <nav aria-label="Dashboard navigation" className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePick(item.id)}
                style={
                  active
                    ? {
                        backgroundColor: "var(--sidebar-active-bg)",
                        borderColor: "var(--sidebar-active-border)",
                        color: "var(--sidebar-active-text)",
                      }
                    : undefined
                }
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-[10px] border px-3.5 text-left text-[14px] ${
                  active
                    ? "font-semibold shadow-[0_6px_16px_rgba(0,0,0,0.18)]"
                    : "border-transparent font-medium text-[var(--sidebar-muted)] hover:border-[var(--sidebar-border)] hover:bg-[var(--sidebar-surface)] hover:text-[var(--sidebar-text)]"
                }`}
              >
                <Icon
                  style={active ? { color: "var(--sidebar-active-icon)" } : undefined}
                  className={`h-4 w-4 shrink-0 ${active ? "" : "text-[var(--sidebar-muted)]"}`}
                  strokeWidth={1.75}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 space-y-3 border-t border-[var(--sidebar-border)] pt-5">
        <div className="rounded-[12px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-[11px] text-[var(--sidebar-muted)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sidebar-text)]">
              <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[var(--sidebar-accent)]" />
              Vault Storage
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">{usedMb} / 100 MB</span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sidebar-border)]">
            <div
              className="h-full rounded-full bg-[var(--sidebar-accent)]"
              style={{ width: `${usedPct}%` }}
            />
          </div>
        </div>

        {user ? (
          <div className="flex items-center gap-2.5 rounded-[12px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] p-2.5">
            <UserAvatar
              name={user.fullName}
              email={user.email}
              avatarUrl={user.avatarUrl}
              size={34}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--sidebar-text)]">
                {user.fullName}
              </p>
              <p className="truncate text-[11px] text-[var(--sidebar-muted)]">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logoutSession()}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-transparent text-[var(--sidebar-muted)] hover:border-[var(--sidebar-border)] hover:text-[var(--sidebar-text)]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : onOpenAuth ? (
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              onOpenAuth();
            }}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] text-xs font-semibold text-[var(--sidebar-text)] hover:border-[var(--sidebar-accent)]"
          >
            <LogIn className="h-3.5 w-3.5 text-[var(--sidebar-accent)]" />
            <span>Sign in to sync</span>
          </button>
        ) : (
          <Link
            href="/login"
            onClick={onCloseMobile}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] text-xs font-semibold text-[var(--sidebar-text)] hover:border-[var(--sidebar-accent)]"
          >
            <LogIn className="h-3.5 w-3.5 text-[var(--sidebar-accent)]" />
            <span>Sign in to sync</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: independent sidebar panel separated cleanly with gap */}
      <aside className="shadow-classic-card hidden md:block h-full w-64 shrink-0 overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 top-20 z-30 flex p-2 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 top-20 cursor-pointer bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="shadow-classic-hero relative z-10 h-full w-72 max-w-[82vw] overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
