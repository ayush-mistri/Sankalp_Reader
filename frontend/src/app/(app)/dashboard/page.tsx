"use client";

import Link from "next/link";
import { ArrowLeft, Menu, Sparkles, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { UiModeToggle } from "@/components/UiModeToggle";
import { SankalpLogo } from "@/components/SankalpLogo";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { AdminContentInline, type AdminTab } from "@/components/dashboard/AdminContentInline";
import { BillingContentInline } from "@/components/dashboard/BillingContentInline";
import { DashboardContent } from "@/components/dashboard/DashboardContent";
import { DashboardSidebar, type DashboardTab } from "@/components/dashboard/DashboardSidebar";
import { HelpContentInline } from "@/components/dashboard/HelpContentInline";
import { HighlightsContentInline } from "@/components/dashboard/HighlightsContentInline";
import { LibraryContentInline } from "@/components/dashboard/LibraryContentInline";
import { ProfileMenu, type ProfileSection } from "@/components/dashboard/ProfileMenu";
import { allowHomeNavigation } from "@/components/landing/LandingAuthRedirect";
import { SettingsContentInline } from "@/components/dashboard/SettingsContentInline";
import { WordFlashGameInline } from "@/components/dashboard/WordFlashGameInline";
import { ReaderWorkspace } from "@/components/reader/ReaderWorkspace";
import {
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  subscribeLibrary,
  syncCloudBooksToStore,
  syncCloudTrashToStore,
} from "@/lib/localBookStore";
import {
  fetchAndHydrateWorkspaceFromDb,
  startWorkspaceAutoSync,
} from "@/lib/workspaceSync";
import { apiFetch, formatBytes } from "@/lib/api";
import type { BookItem } from "@/lib/types";
import { getSampleBook } from "@/lib/sampleBooks";
import { useAuthSession } from "@/lib/useAuthSession";
import { useOAuthError } from "@/lib/useOAuthError";
import type { BillingPlanId } from "@/lib/types";

const TAB_TITLES: Record<DashboardTab, string> = {
  home: "Overview",
  library: "Library",
  highlights: "Highlights",
  game: "Word Flash",
};

const SECTION_TITLES: Record<ProfileSection, string> = {
  profile: "Profile",
  settings: "Settings",
  billing: "Membership",
  help: "Help",
  admin: "Admin",
};

interface DashboardNavEntry {
  tab: DashboardTab;
  profileSection: ProfileSection | null;
  readerBookId: string | null;
}

export default function DashboardPage() {
  const { user, checked } = useAuthSession();
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>("home");
  const [adminTab, setAdminTab] = useState<AdminTab>("overview");
  const [profileSection, setProfileSection] = useState<ProfileSection | null>(null);
  const [billingPlan, setBillingPlan] = useState<BillingPlanId | null>(null);
  const [readerBookId, setReaderBookId] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<DashboardNavEntry[]>([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authDialogMode, setAuthDialogMode] = useState<"login" | "register" | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [authRefreshKey, setAuthRefreshKey] = useState(0);
  const [dismissedTrialUserId, setDismissedTrialUserId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem("sankalp_trial_ended_dismissed_user");
    } catch {
      return null;
    }
  });
  const showTrialEndedDialog = Boolean(
    user?.trialExpired &&
      !user?.isAdmin &&
      dismissedTrialUserId !== user.id &&
      profileSection !== "billing"
  );

  function dismissTrialEndedDialog() {
    if (!user?.id) return;
    try {
      window.localStorage.setItem("sankalp_trial_ended_dismissed_user", user.id);
    } catch {
      // Ignore storage failures
    }
    setDismissedTrialUserId(user.id);
  }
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
    if (!user?.id || user.isAdmin) return;
    let active = true;
    let stopAutoSync: (() => void) | null = null;

    Promise.all([
      apiFetch<BookItem[]>("/api/books"),
      apiFetch<Array<BookItem & { deletedAtUtc?: string | null }>>("/api/books/trash").catch(
        () => []
      ),
      fetchAndHydrateWorkspaceFromDb().catch(() => undefined),
    ])
      .then(([cloudBooks, cloudTrash]) => {
        if (!active) return;
        syncCloudBooksToStore(cloudBooks);
        syncCloudTrashToStore(cloudTrash);
        return fetchAndHydrateWorkspaceFromDb().catch(() => undefined);
      })
      .then(() => {
        if (active) {
          setHydratedUserId(user.id);
          stopAutoSync = startWorkspaceAutoSync();
        }
      })
      .catch(() => {
        if (active) {
          setHydratedUserId(user.id);
          stopAutoSync = startWorkspaceAutoSync();
        }
      });

    return () => {
      active = false;
      stopAutoSync?.();
    };
  }, [user?.id, user?.isAdmin]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const section = params.get("section");
    const plan = params.get("plan");
    const tabParam = params.get("tab");
    const bookParam = params.get("book")?.trim() || null;
    const isKnownSection =
      section === "profile" ||
      section === "settings" ||
      section === "billing" ||
      section === "help" ||
      section === "admin";
    const isKnownTab = tabParam === "home" || tabParam === "library" || tabParam === "game";
    if (!isKnownSection && plan !== "monthly" && plan !== "six_month" && !isKnownTab && !bookParam) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (isKnownTab) {
        setActiveTab(tabParam);
      } else if (bookParam) {
        setActiveTab("library");
      }
      if (bookParam) {
        setProfileSection(null);
        setReaderBookId(bookParam);
      }
      if (isKnownSection) {
        setProfileSection(section);
      }
      if (plan === "monthly" || plan === "six_month") {
        setProfileSection("billing");
        setBillingPlan(plan);
      }
      params.delete("section");
      params.delete("plan");
      params.delete("tab");
      params.delete("book");
      const rest = params.toString();
      window.history.replaceState({}, "", rest ? `/dashboard?${rest}` : "/dashboard");
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.history.state?.srNav) {
      window.history.replaceState(
        {
          srNav: {
            tab: "home" as DashboardTab,
            profileSection: null as ProfileSection | null,
            readerBookId: null as string | null,
          },
        },
        "",
        window.location.href
      );
    }

    function onPopState(e: PopStateEvent) {
      const target = e.state?.srNav as DashboardNavEntry | undefined;
      if (target) {
        setActiveTab(target.tab);
        setProfileSection(target.profileSection);
        setReaderBookId(target.readerBookId);
        setNavHistory((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
        return;
      }
      setActiveTab("home");
      setProfileSection(null);
      setReaderBookId(null);
      setNavHistory([]);
    }

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function pushHistoryIfChanged(next: DashboardNavEntry) {
    if (
      next.tab === activeTab &&
      next.profileSection === profileSection &&
      next.readerBookId === readerBookId
    ) {
      return;
    }
    if (typeof window !== "undefined") {
      window.history.pushState(
        { srNav: next },
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }
    setNavHistory((prev) => {
      const current: DashboardNavEntry = {
        tab: activeTab,
        profileSection,
        readerBookId,
      };
      const last = prev[prev.length - 1];
      if (
        last &&
        last.tab === current.tab &&
        last.profileSection === current.profileSection &&
        last.readerBookId === current.readerBookId
      ) {
        return prev;
      }
      return [...prev.slice(-19), current];
    });
  }

  function handleSelectTab(tab: DashboardTab) {
    pushHistoryIfChanged({ tab, profileSection: null, readerBookId: null });
    setActiveTab(tab);
    setProfileSection(null);
    setReaderBookId(null);
  }

  function handleSelectProfileSection(section: ProfileSection) {
    pushHistoryIfChanged({ tab: activeTab, profileSection: section, readerBookId: null });
    setProfileSection(section);
    setReaderBookId(null);
  }

  function handleOpenBook(bookId: string) {
    pushHistoryIfChanged({ tab: activeTab, profileSection: null, readerBookId: bookId });
    setProfileSection(null);
    setReaderBookId(bookId);
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }

  function handleGoBack() {
    if (navHistory.length > 0 && typeof window !== "undefined") {
      window.history.back();
      return;
    }
    if (readerBookId) {
      setReaderBookId(null);
      return;
    }
    if (profileSection) {
      setProfileSection(null);
    }
  }

  const prevNavEntry = navHistory[navHistory.length - 1] ?? null;
  const backTargetLabel = prevNavEntry
    ? prevNavEntry.readerBookId
      ? "Reader"
      : prevNavEntry.profileSection
        ? SECTION_TITLES[prevNavEntry.profileSection]
        : TAB_TITLES[prevNavEntry.tab]
    : readerBookId || profileSection
      ? TAB_TITLES[activeTab]
      : null;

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

  const isDashboardReady = checked && (!user?.id || user.isAdmin || hydratedUserId === user.id);

  if (!isDashboardReady) {
    return (
      <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-5 bg-[var(--bg)] px-4 text-[var(--text)]">
        <SankalpLogo size={54} />
        <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--muted)]">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]"
          />
          <span>Preparing your reading desk...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`dashboard-shell flex w-full flex-col gap-0 p-0 pt-[env(safe-area-inset-top)] text-[var(--text)] overflow-x-clip bg-[var(--bg)] md:h-dvh md:flex-row md:gap-2 md:p-2 md:overflow-hidden ${
        readerBookId ? "h-dvh overflow-hidden" : "min-h-dvh"
      }`}
    >
      {/* Left Panel: Full-height Sidebar */}
      <DashboardSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        adminTab={adminTab}
        onSelectAdminTab={(tab) => {
          setProfileSection(null);
          setAdminTab(tab);
        }}
        onOpenAuth={() => setAuthDialogMode("login")}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Right Column: Navbar positioned strictly over Right Content */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0 md:gap-2 md:h-full">
        {/* Top Navbar (only spans above right-side content) */}
        <header
          className={`z-40 h-16 w-full shrink-0 border-b border-[var(--border)] bg-[var(--surface)] md:rounded-[14px] md:border md:static ${
            readerBookId ? "static" : "sticky top-0 md:top-2"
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

              {backTargetLabel ? (
                <button
                  type="button"
                  onClick={handleGoBack}
                  aria-label={`Back to ${backTargetLabel}`}
                  title={`Back to ${backTargetLabel}`}
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                </button>
              ) : (
                <Link
                  href="/"
                  onClick={allowHomeNavigation}
                  aria-label="Back to home page"
                  title="Home"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                </Link>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {!user?.isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setReaderBookId(null);
                    handleSelectTab("game");
                  }}
                  aria-label="Open Word Flash game"
                  title="Word Flash"
                  aria-pressed={activeTab === "game" && !profileSection && !readerBookId}
                  className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    activeTab === "game" && !profileSection && !readerBookId
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                  }`}
                >
                  <Sparkles className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                </button>
              )}
              <UiModeToggle />
              {!user?.isAdmin && (
                <ProfileMenu
                  activeSection={profileSection}
                  onSelectSection={handleSelectProfileSection}
                  onOpenAuth={() => setAuthDialogMode("login")}
                />
              )}
            </div>
          </div>
        </header>

        {/* Right Content Panel */}
        <section
          data-reader-scroll-root
          className={`flex flex-1 min-h-0 min-w-0 flex-col bg-[var(--panel-bg)] md:rounded-[14px] md:border md:border-[var(--border)] ${
            readerBookId ? "overflow-hidden" : "overflow-x-clip md:overflow-y-auto md:overscroll-contain"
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
              {profileSection === "profile" && (
                <SettingsContentInline
                  key={`${authRefreshKey}-profile`}
                  view="profile"
                  onOpenAuth={(mode) => setAuthDialogMode(mode)}
                  onOpenBilling={() => handleSelectProfileSection("billing")}
                />
              )}
              {profileSection === "settings" && (
                <SettingsContentInline
                  key={`${authRefreshKey}-settings`}
                  view="settings"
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
              {profileSection === "admin" && user?.isAdmin && <AdminContentInline activeTab={adminTab} />}
              {profileSection === "admin" && !user?.isAdmin && (
                <div className="shadow-classic-card rounded-[16px] border border-[var(--danger-border)] bg-[var(--danger-bg)] p-6 text-sm text-[var(--danger-text)]">
                  Admin Overview is restricted to the administrator account.
                </div>
              )}
            </div>
          ) : user?.isAdmin ? (
            <div
              key={`admin-${adminTab}`}
              className="panel-enter w-full px-3.5 py-4 sm:px-7 sm:py-7 lg:px-9 lg:py-8"
            >
              <AdminContentInline activeTab={adminTab} />
            </div>
          ) : (
            <div
              key={`tab-${activeTab}`}
              className="panel-enter w-full px-3.5 py-4 sm:px-7 sm:py-7 lg:px-9 lg:py-8"
            >
              {user && !user.isAdmin && user.usedStorageBytes > user.maxStorageBytes && (
                <div
                  role="status"
                  className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#D99B26]/45 bg-[#D99B26]/10 px-4 py-3 text-xs"
                >
                  <p className="min-w-0 flex-1 leading-relaxed text-[var(--text)]">
                    <strong className="font-semibold">7-Day Storage Grace Window:</strong>{" "}
                    Your vault uses{" "}
                    <span className="font-mono font-semibold">
                      {formatBytes(user.usedStorageBytes)}
                    </span>{" "}
                    of your{" "}
                    <span className="font-mono font-semibold">
                      {formatBytes(user.maxStorageBytes)}
                    </span>{" "}
                    Free limit. Export or remove extra books within 7 days, or renew Pro — your highlights stay safe.
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectTab("library")}
                      className="inline-flex min-h-[32px] cursor-pointer items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                    >
                      Manage Library
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectProfileSection("billing")}
                      className="inline-flex min-h-[32px] cursor-pointer items-center rounded-[8px] bg-[var(--accent)] px-3 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                    >
                      Renew Pro
                    </button>
                  </div>
                </div>
              )}
              {activeTab === "home" && (
                <DashboardContent
                  onOpenBook={handleOpenBook}
                  onGoToLibrary={() => handleSelectTab("library")}
                  onGoToGame={() => handleSelectTab("game")}
                />
              )}
              {activeTab === "library" && (
                <LibraryContentInline
                  onOpenBook={handleOpenBook}
                  onOpenAuth={(mode, notice) => {
                    setAuthNotice(notice ?? null);
                    setAuthDialogMode(mode);
                  }}
                />
              )}
              {activeTab === "highlights" && (
                <HighlightsContentInline onOpenBook={handleOpenBook} />
              )}
              {activeTab === "game" && <WordFlashGameInline />}
            </div>
          )}
        </section>
      </div>

      {showTrialEndedDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="trial-ended-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div className="shadow-classic-hero dialog-enter w-full max-w-md rounded-[20px] border border-[#D4A359]/45 bg-[var(--surface)] p-6 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
              7-Day Pro Trial Ended
            </p>
            <h2 id="trial-ended-title" className="mt-2 font-serif text-2xl font-semibold text-[var(--text)]">
              Continue on Free Plan
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">
              Your 7-day Pro trial is now off, and you can continue reading on the{" "}
              <strong className="text-[var(--text)]">Free plan (50 MB vault · up to 20 MB per file)</strong>.
              All your uploaded books and highlights are safely preserved.
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={dismissTrialEndedDialog}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] shadow-sm hover:bg-[var(--accent-hover)]"
              >
                Continue with Free (50 MB)
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissTrialEndedDialog();
                  handleSelectProfileSection("billing");
                }}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Upgrade to Pro (from ₹99/mo)
              </button>
            </div>
          </div>
        </div>
      )}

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
    </div>
  );
}
