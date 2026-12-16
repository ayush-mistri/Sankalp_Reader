"use client";

import Link from "next/link";
import { ArrowLeft, Menu, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { UiModeToggle } from "@/components/UiModeToggle";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { AdminContentInline } from "@/components/dashboard/AdminContentInline";
import { BillingContentInline } from "@/components/dashboard/BillingContentInline";
import { DashboardContent } from "@/components/dashboard/DashboardContent";
import { DashboardSidebar, type DashboardTab } from "@/components/dashboard/DashboardSidebar";
import { HelpContentInline } from "@/components/dashboard/HelpContentInline";
import { LibraryContentInline } from "@/components/dashboard/LibraryContentInline";
import { ProfileMenu, type ProfileSection } from "@/components/dashboard/ProfileMenu";
import { SettingsContentInline } from "@/components/dashboard/SettingsContentInline";
import { WorkspaceModeModal } from "@/components/dashboard/WorkspaceModeModal";
import { WorkspaceModeSwitch } from "@/components/dashboard/WorkspaceModeSettings";
import { ReaderWorkspace } from "@/components/reader/ReaderWorkspace";
import { useWorkspacePrefs } from "@/lib/workspaceModeStore";
import {
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  subscribeLibrary,
} from "@/lib/localBookStore";
import { getSampleBook } from "@/lib/sampleBooks";
import { useAuthSession } from "@/lib/useAuthSession";
import { useOAuthError } from "@/lib/useOAuthError";
import type { BillingPlanId } from "@/lib/types";

const TAB_TITLES: Record<DashboardTab, string> = {
  home: "Overview",
  library: "Library",
};

export default function DashboardPage() {
  const { user } = useAuthSession();
  const [activeTab, setActiveTab] = useState<DashboardTab>("home");
  const [profileSection, setProfileSection] = useState<ProfileSection | null>(null);
  const [billingPlan, setBillingPlan] = useState<BillingPlanId | null>(null);
  const [readerBookId, setReaderBookId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authDialogMode, setAuthDialogMode] = useState<"login" | "register" | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [authRefreshKey, setAuthRefreshKey] = useState(0);
  const { prefs: workspacePrefs, hydrated: workspaceHydrated } = useWorkspacePrefs();
  const librarySnap = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );

  useOAuthError("/dashboard", (err) => {
    setOauthError(err);
    setAuthDialogMode("login");
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const section = params.get("section");
    const plan = params.get("plan");
    const isKnownSection =
      section === "settings" || section === "billing" || section === "help" || section === "admin";
    if (!isKnownSection && plan !== "monthly" && plan !== "six_month") {
      return;
    }

    const timer = window.setTimeout(() => {
      if (isKnownSection) {
        setProfileSection(section);
      }
      if (plan === "monthly" || plan === "six_month") {
        setProfileSection("billing");
        setBillingPlan(plan);
      }
      params.delete("section");
      params.delete("plan");
      const rest = params.toString();
      window.history.replaceState({}, "", rest ? `/dashboard?${rest}` : "/dashboard");
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  function handleSelectTab(tab: DashboardTab) {
    setActiveTab(tab);
    setProfileSection(null);
    setReaderBookId(null);
  }

  function handleSelectProfileSection(section: ProfileSection) {
    setProfileSection(section);
    setReaderBookId(null);
  }

  function handleOpenBook(bookId: string) {
    setProfileSection(null);
    setReaderBookId(bookId);
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }

  const storedBook = readerBookId
    ? librarySnap.books.find((b) => b.id === readerBookId)
    : undefined;
  const sampleBook = readerBookId ? getSampleBook(readerBookId) : null;
  const activeBook = readerBookId
    ? {
        title: storedBook?.title ?? sampleBook?.title ?? "Study Document",
        author: storedBook?.author ?? sampleBook?.author ?? "Sankalp Reader",
        paragraphs: sampleBook?.paragraphs ?? [],
        highlights: sampleBook?.highlights ?? [],
      }
    : null;

  return (
    <div
      className={`dashboard-shell flex w-full flex-col gap-2 bg-[var(--bg)] p-2 text-[var(--text)] md:h-dvh md:flex-row md:overflow-hidden ${
        readerBookId ? "h-dvh overflow-hidden" : "min-h-dvh"
      }`}
    >
      {/* Left Panel: Full-height Sidebar */}
      <DashboardSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAuth={() => setAuthDialogMode("login")}
        onOpenCustomSettings={() => handleSelectProfileSection("settings")}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Right Column: Navbar positioned strictly over Right Content */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:h-full">
        {/* Top Navbar (only spans above right-side content) */}
        <header
          className={`shadow-classic-card z-40 h-16 w-full shrink-0 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] md:static ${
            readerBookId ? "static" : "sticky top-2"
          }`}
        >
          <div className="flex h-full w-full items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-9">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen((v) => !v)}
                aria-expanded={mobileNavOpen}
                aria-label={mobileNavOpen ? "Close sidebar navigation" : "Open sidebar navigation"}
                className="md:hidden inline-flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
              >
                {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              {readerBookId ? (
                <button
                  type="button"
                  onClick={() => setReaderBookId(null)}
                  className="inline-flex min-h-[40px] min-w-0 items-center gap-1.5 sm:gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                  <span className="truncate max-w-[9rem] sm:max-w-none">Back to {TAB_TITLES[activeTab]}</span>
                </button>
              ) : profileSection ? (
                <button
                  type="button"
                  onClick={() => setProfileSection(null)}
                  className="inline-flex min-h-[40px] min-w-0 items-center gap-1.5 sm:gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                  <span className="truncate max-w-[9rem] sm:max-w-none">Back to {TAB_TITLES[activeTab]}</span>
                </button>
              ) : (
                <Link
                  href="/"
                  aria-label="Back to home page"
                  className="inline-flex min-h-[40px] items-center gap-1.5 sm:gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                  <span>Home</span>
                </Link>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden sm:inline-flex">
                <WorkspaceModeSwitch
                  onOpenCustomSettings={() => handleSelectProfileSection("settings")}
                />
              </div>
              <UiModeToggle />
              <ProfileMenu
                activeSection={profileSection}
                onSelectSection={handleSelectProfileSection}
              />
            </div>
          </div>
        </header>

        {/* Right Content Panel */}
        <section
          data-reader-scroll-root
          className={`shadow-classic-card flex flex-1 min-h-0 min-w-0 flex-col rounded-[14px] border border-[var(--border)] bg-[var(--panel-bg)] ${
            readerBookId ? "overflow-hidden" : "md:overflow-y-auto md:overscroll-contain"
          }`}
        >
          {readerBookId && activeBook ? (
            <ReaderWorkspace
              key={`reader-${readerBookId}`}
              bookId={readerBookId}
              title={activeBook.title}
              author={activeBook.author}
              paragraphs={activeBook.paragraphs}
              initialHighlights={activeBook.highlights}
              onBack={() => setReaderBookId(null)}
              embedded
            />
          ) : profileSection ? (
            <div
              key={`profile-${profileSection}`}
              className="panel-enter w-full px-3.5 py-4 sm:px-7 sm:py-7 lg:px-9 lg:py-8"
            >
              {profileSection === "settings" && (
                <SettingsContentInline
                  key={authRefreshKey}
                  onOpenAuth={(mode) => setAuthDialogMode(mode)}
                />
              )}
              {profileSection === "billing" && (
                <BillingContentInline
                  initialPlan={billingPlan}
                  onClearInitialPlan={() => setBillingPlan(null)}
                  onOpenAuth={(mode, notice) => {
                    setAuthNotice(notice ?? null);
                    setAuthDialogMode(mode);
                  }}
                />
              )}
              {profileSection === "help" && <HelpContentInline />}
              {profileSection === "admin" && user?.isAdmin && <AdminContentInline />}
              {profileSection === "admin" && !user?.isAdmin && (
                <div className="shadow-classic-card rounded-[16px] border border-[var(--danger-border)] bg-[var(--danger-bg)] p-6 text-sm text-[var(--danger-text)]">
                  Admin Overview is restricted to the administrator account.
                </div>
              )}
            </div>
          ) : (
            <div
              key={`tab-${activeTab}`}
              className="panel-enter w-full px-3.5 py-4 sm:px-7 sm:py-7 lg:px-9 lg:py-8"
            >
              {activeTab === "home" && <DashboardContent onOpenBook={handleOpenBook} />}
              {activeTab === "library" && <LibraryContentInline onOpenBook={handleOpenBook} />}
            </div>
          )}
        </section>
      </div>

      <AuthDialog
        open={authDialogMode !== null}
        initialMode={authDialogMode ?? "login"}
        initialError={oauthError}
        contextNotice={authNotice}
        oauthReturnUrl={
          profileSection === "billing"
            ? `/dashboard?section=billing${billingPlan ? `&plan=${billingPlan}` : ""}`
            : "/dashboard"
        }
        onClose={() => {
          setAuthDialogMode(null);
          setAuthNotice(null);
          setOauthError(null);
        }}
        onSuccess={() => {
          setAuthNotice(null);
          setOauthError(null);
          setAuthRefreshKey((k) => k + 1);
        }}
      />

      <WorkspaceModeModal
        open={
          workspaceHydrated &&
          !workspacePrefs.onboardingCompleted &&
          authDialogMode === null
        }
        currentMode={workspacePrefs.mode}
      />
    </div>
  );
}
