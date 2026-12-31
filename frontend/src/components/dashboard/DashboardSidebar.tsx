"use client";

import Link from "next/link";
import {
  BarChart3,
  CreditCard,
  Highlighter,
  Home,
  Library,
  Lightbulb,
  LogIn,
  LogOut,
  Shield,
  Users,
  X,
} from "lucide-react";
import type { AdminTab } from "@/components/dashboard/AdminContentInline";
import { useState, useSyncExternalStore } from "react";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatBytes, logoutSession } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";
import { useScrollLock } from "@/lib/useScrollLock";
import { SankalpLogo } from "@/components/SankalpLogo";
import { SuggestionDialog } from "@/components/support/SuggestionDialog";
import { allowHomeNavigation } from "@/components/landing/LandingAuthRedirect";
import {
  getGuestUsedStorageBytes,
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  subscribeLibrary,
} from "@/lib/localBookStore";

export type DashboardTab =
  | "home"
  | "library"
  | "highlights"
  | "game";

interface DashboardSidebarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  adminTab?: AdminTab;
  onSelectAdminTab?: (tab: AdminTab) => void;
  onOpenAuth?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_ITEMS: { id: DashboardTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Overview", icon: Home },
  { id: "library", label: "Library", icon: Library },
  { id: "highlights", label: "Highlights", icon: Highlighter },
];

const ADMIN_NAV_ITEMS: { id: AdminTab; label: string; icon: typeof Shield }[] = [
  { id: "overview", label: "Dashboard", icon: Shield },
  { id: "users", label: "Users", icon: Users },
  { id: "orders", label: "Orders", icon: CreditCard },
  { id: "suggestions", label: "Suggestions", icon: Lightbulb },
];

export function DashboardSidebar({
  activeTab,
  onSelectTab,
  adminTab = "overview",
  onSelectAdminTab,
  onOpenAuth,
  mobileOpen = false,
  onCloseMobile,
}: DashboardSidebarProps) {
  const { user } = useAuthSession();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  useScrollLock(mobileOpen);
  const { books, trash } = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const guestUsedBytes = getGuestUsedStorageBytes(books, trash);
  const usedBytes = user ? user.usedStorageBytes : guestUsedBytes;
  const maxBytes = user ? user.maxStorageBytes : 50 * 1024 * 1024;
  const usedPct =
    maxBytes > 0 && usedBytes > 0
      ? Math.min(100, Math.max(2, Math.round((usedBytes / maxBytes) * 100)))
      : 0;

  function handlePick(tab: DashboardTab) {
    onSelectTab(tab);
    onCloseMobile?.();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--sidebar-border)] pb-3">
          <Link
            href="/"
            onClick={() => {
              allowHomeNavigation();
              onCloseMobile?.();
            }}
            className="inline-flex min-w-0 items-center"
          >
            <SankalpLogo compact size={38} />
          </Link>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] text-[var(--sidebar-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="pb-2">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--sidebar-muted)]">
            {user?.isAdmin ? "Admin Console" : "Reading Desk"}
          </p>
        </div>

        <nav aria-label="Dashboard navigation" className="space-y-1.5">
          {user?.isAdmin ? (
            ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = adminTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectAdminTab?.(item.id);
                    onCloseMobile?.();
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--sidebar-active-bg)",
                          borderColor: "var(--sidebar-active-border)",
                          color: "var(--sidebar-active-text)",
                        }
                      : undefined
                  }
                  className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-[10px] border px-3.5 text-left text-[14px] ${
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
            })
          ) : (
            NAV_ITEMS.map((item) => {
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
            })
          )}
        </nav>
      </div>

      <div className="mt-6 space-y-3 border-t border-[var(--sidebar-border)] pt-5">
        {!user?.isAdmin && (
          <>
            <div className="rounded-[12px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-[11px] text-[var(--sidebar-muted)]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sidebar-text)]">
                  <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[var(--sidebar-accent)]" />
                  Vault Storage
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap">
                  {formatBytes(usedBytes)} / {formatBytes(maxBytes)}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sidebar-border)]">
                <div
                  className="h-full rounded-full bg-[var(--sidebar-accent)]"
                  style={{ width: `${usedPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                setSuggestOpen(true);
              }}
              className="flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] text-xs font-medium text-[var(--sidebar-muted)] hover:border-[var(--sidebar-accent)] hover:text-[var(--sidebar-text)]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[var(--sidebar-accent)]" />
              <span>Suggest an idea</span>
            </button>
          </>
        )}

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
              onClick={() => setConfirmLogoutOpen(true)}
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
      <aside className="shadow-classic-card hidden md:block h-full w-56 lg:w-64 shrink-0 overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-0 z-[60] flex p-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:hidden transition-opacity duration-300 ease-out ${
          mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        role="dialog"
        aria-modal={mobileOpen ? "true" : undefined}
        aria-hidden={!mobileOpen}
        aria-label="Workspace navigation"
      >
        <div
          className="fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-[2px]"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
        <aside
          className={`shadow-classic-hero relative z-10 h-full w-72 max-w-[85vw] overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileOpen ? "translate-x-0" : "-translate-x-[110%]"
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign out?"
        description="Are you sure you want to sign out of your Sankalp Reader account?"
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          void logoutSession();
        }}
      />
      <SuggestionDialog open={suggestOpen} onClose={() => setSuggestOpen(false)} />
    </>
  );
}
