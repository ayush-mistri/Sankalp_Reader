"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { UiModeToggle } from "@/components/UiModeToggle";
import { InstallAppButton } from "@/components/InstallAppButton";
import { SankalpLogo } from "@/components/SankalpLogo";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { useAuthSession } from "@/lib/useAuthSession";
import { useOAuthError } from "@/lib/useOAuthError";
import { useScrollLock } from "@/lib/useScrollLock";

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#shelf", label: "Your shelf" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

export function Navbar() {
  const router = useRouter();
  const { user } = useAuthSession();
  const [open, setOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<"login" | "register">("login");
  const [authContextNotice, setAuthContextNotice] = useState<string | null>(null);
  useScrollLock(open);
  const [oauthError, setOauthError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get("auth");
    const verifiedParam = params.get("verified");
    const verifyErrorParam = params.get("verifyError");
    if (authParam !== "login" && authParam !== "register" && !verifiedParam && !verifyErrorParam) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (authParam === "register") {
        setAuthInitialMode("register");
      } else {
        setAuthInitialMode("login");
      }
      if (verifiedParam === "1") {
        setAuthContextNotice("Email verified successfully. You can now sign in.");
      }
      if (verifyErrorParam) {
        setOauthError(verifyErrorParam);
      }
      setAuthOpen(true);
      params.delete("auth");
      params.delete("verified");
      params.delete("verifyError");
      const rest = params.toString();
      window.history.replaceState({}, "", rest ? `/?${rest}` : "/");
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useOAuthError("/", (err) => {
    setOauthError(err);
    setAuthOpen(true);
  });

  const firstName = user?.fullName?.trim()
    ? user.fullName.trim().split(/\s+/)[0]
    : "Account";

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex min-h-[4.5rem] sm:min-h-[5.25rem] w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-7 lg:px-10">
          <Link
            href="/"
            className="inline-flex min-h-[44px] min-w-0 items-center text-[var(--text)]"
          >
            <SankalpLogo size={42} />
          </Link>

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-5 xl:gap-7">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex min-h-[44px] items-center whitespace-nowrap text-[14px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden lg:flex shrink-0 items-center gap-2.5">
            <InstallAppButton />
            <UiModeToggle />
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] pl-1.5 pr-3.5 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                <UserAvatar
                  name={user.fullName}
                  email={user.email}
                  avatarUrl={user.avatarUrl}
                  size={26}
                />
                <span className="max-w-[110px] truncate">{firstName}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex h-10 cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Log in
              </button>
            )}
          </div>

          <div className="lg:hidden flex shrink-0 items-center gap-2">
            <InstallAppButton />
            <UiModeToggle />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text)]"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {open && (
        <>
          <div
            className="lg:hidden fixed inset-0 top-[4.5rem] z-40 cursor-pointer bg-black/60 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="lg:hidden fixed left-0 right-0 top-[4.5rem] z-50 max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-b border-t border-[var(--border)] bg-[var(--surface)]/98 px-4 sm:px-7 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2 shadow-[var(--shadow-lift)] backdrop-blur-md">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex min-h-[42px] items-center text-[15px] font-medium text-[var(--text)]"
              >
                {link.label}
              </a>
            ))}
            <div className="flex flex-col gap-2.5 pt-2">
              {user ? (
                <Link
                  href="/dashboard"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-[13px] font-semibold text-[var(--text)]"
                >
                  <UserAvatar
                    name={user.fullName}
                    email={user.email}
                    avatarUrl={user.avatarUrl}
                    size={24}
                  />
                  <span>Signed in as {firstName}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setAuthOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-[13px] font-semibold text-[var(--text)]"
                >
                  Log in
                </button>
              )}
            </div>
          </div>
        </>
      )}

      <AuthDialog
        open={authOpen}
        initialMode={authInitialMode}
        initialError={oauthError}
        contextNotice={authContextNotice}
        onClose={() => {
          setAuthOpen(false);
          setOauthError(null);
          setAuthContextNotice(null);
        }}
        onSuccess={() => {
          setOauthError(null);
          setAuthContextNotice(null);
          router.push("/dashboard");
        }}
      />
    </>
  );
}
