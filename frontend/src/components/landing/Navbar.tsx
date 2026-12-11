"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { UiModeToggle } from "@/components/UiModeToggle";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { useAuthSession } from "@/lib/useAuthSession";
import { useOAuthError } from "@/lib/useOAuthError";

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
  const [oauthError, setOauthError] = useState<string | null>(null);

  useOAuthError("/", (err) => {
    setOauthError(err);
    setAuthOpen(true);
  });

  const firstName = user?.fullName?.trim()
    ? user.fullName.trim().split(/\s+/)[0]
    : "Account";

  return (
    <>
      <header className="sticky top-0 z-50 h-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex h-full w-[82%] max-w-[1600px] items-center justify-between max-[860px]:w-full max-[860px]:px-5">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 text-[var(--text)]"
          >
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M5 7.5C5 6.67 5.67 6 6.5 6H14.5C15.33 6 16 6.67 16 7.5V25.5C14.8 24.7 13 24.5 11.5 24.5H6.5C5.67 24.5 5 23.83 5 23V7.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M27 7.5C27 6.67 26.33 6 25.5 6H17.5C16.67 6 16 6.67 16 7.5V25.5C17.2 24.7 19 24.5 20.5 24.5H25.5C26.33 24.5 27 23.83 27 23V7.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path d="M20.5 6V15.5L22.5 13.75L24.5 15.5V6" fill="#D4A359" />
            </svg>
            <span className="font-serif text-xl font-semibold tracking-tight text-[var(--text)]">
              Sankalp Reader
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden min-[861px]:flex items-center gap-6">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden min-[861px]:flex items-center gap-2.5">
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
                className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Log in
              </button>
            )}
            <Link
              href="/dashboard"
              className="inline-flex min-h-[40px] items-center rounded-[10px] bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              Open Study Desk
            </Link>
          </div>

          <div className="min-[861px]:hidden flex items-center gap-2">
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

        {open && (
          <div className="min-[861px]:hidden border-t border-[var(--border)] bg-[var(--surface)] px-5 py-4 space-y-2">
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
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-fg)]"
              >
                Open Study Desk
              </Link>
            </div>
          </div>
        )}
      </header>

      <AuthDialog
        open={authOpen}
        initialMode="login"
        initialError={oauthError}
        onClose={() => {
          setAuthOpen(false);
          setOauthError(null);
        }}
        onSuccess={() => {
          setOauthError(null);
          router.push("/dashboard");
        }}
      />
    </>
  );
}
