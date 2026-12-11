"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { apiFetch, setAuthSession } from "@/lib/api";
import type { AuthResponse } from "@/lib/types";

interface RegisterResponse {
  message: string;
  devVerificationPath?: string | null;
}

interface AuthDialogProps {
  open: boolean;
  initialMode?: "login" | "register";
  initialError?: string | null;
  contextNotice?: string | null;
  oauthReturnUrl?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export function AuthDialog({
  open,
  initialMode = "login",
  initialError = null,
  contextNotice = null,
  oauthReturnUrl,
  onClose,
  onSuccess,
}: AuthDialogProps) {
  if (!open) return null;
  return (
    <AuthDialogInner
      key={`${initialMode}-${initialError ?? ""}-${contextNotice ?? ""}`}
      initialMode={initialMode}
      initialError={initialError}
      contextNotice={contextNotice}
      oauthReturnUrl={oauthReturnUrl}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function AuthDialogInner({
  initialMode,
  initialError,
  contextNotice,
  oauthReturnUrl,
  onClose,
  onSuccess,
}: {
  initialMode: "login" | "register";
  initialError: string | null;
  contextNotice: string | null;
  oauthReturnUrl?: string;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [registerResult, setRegisterResult] = useState<RegisterResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<AuthResponse>(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        },
        false
      );
      setAuthSession(data.accessToken, data.user);
      onClose();
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setRegisterResult(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<RegisterResponse>(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify({ fullName, email, password }),
        },
        false
      );
      setRegisterResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
    setRegisterResult(null);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "login" ? "Sign in to Sankalp Reader" : "Create a Sankalp Reader account"}
      onClick={onClose}
      className="backdrop-enter fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/60 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="dialog-enter shadow-classic-hero flex w-full max-w-md cursor-default flex-col overflow-y-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)] sm:min-h-[560px] sm:max-h-[92dvh] sm:p-7"
      >
          <div className="flex shrink-0 items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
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
              <span className="font-serif text-lg font-semibold">Sankalp Reader</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close login dialog"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Toggle */}
          <div className="mt-4 grid shrink-0 grid-cols-2 gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-1">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`min-h-[36px] rounded-[9px] text-xs font-semibold ${
                mode === "login"
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode("register")}
              className={`min-h-[36px] rounded-[9px] text-xs font-semibold ${
                mode === "register"
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              Create account
            </button>
          </div>

          {mode === "login" ? (
            <div
              key="login"
              className="panel-enter mt-4 flex flex-1 flex-col justify-between"
            >
              <div className="my-auto py-2">
                <div className="text-center">
                  <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
                    Welcome back
                  </h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Sign in to sync your books, highlights, and revision streak.
                  </p>
                </div>

                {contextNotice && (
                  <p className="mt-3 rounded-[10px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-3.5 py-2 text-center text-xs text-[var(--text)]">
                    {contextNotice}
                  </p>
                )}

                <div className="mt-4">
                  <GoogleSignInButton returnUrl={oauthReturnUrl} onError={setError} />
                  <div className="my-3.5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-[var(--border)]" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      or with email
                    </span>
                    <div className="h-px flex-1 bg-[var(--border)]" />
                  </div>
                </div>

                <form id="auth-dialog-login-form" onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="dialog-login-email"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
                    >
                      Email
                    </label>
                    <input
                      id="dialog-login-email"
                      type="email"
                      required
                      autoFocus
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="dialog-login-password"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
                    >
                      Password
                    </label>
                    <input
                      id="dialog-login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="mt-1 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs text-[var(--danger-text)]"
                    >
                      {error}
                    </p>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[44px] w-full rounded-[10px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      {submitting ? "Signing in..." : "Sign in"}
                    </button>
                  </div>
                </form>
              </div>

              <p className="mt-3 border-t border-[var(--border)] pt-3 text-center text-[11px] text-[var(--muted)]">
                Private vault · Encrypted sync · Zero ads or tracking
              </p>
            </div>
          ) : (
            <div
              key="signup"
              className="panel-enter mt-4 flex flex-1 flex-col justify-between"
            >
              <div className="my-auto py-2">
                <div className="text-center">
                  <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
                    Begin your library
                  </h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Includes 7-day free trial and 100 MB private book storage.
                  </p>
                </div>

                {contextNotice && !registerResult && (
                  <p className="mt-3 rounded-[10px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-3.5 py-2 text-center text-xs text-[var(--text)]">
                    {contextNotice}
                  </p>
                )}

                {registerResult ? (
                  <div className="mt-5 space-y-3">
                    <p className="rounded-[12px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-4 py-3 text-center text-xs text-[var(--text)]">
                      {registerResult.message}
                    </p>

                    {registerResult.devVerificationPath && (
                      <Link
                        href={registerResult.devVerificationPath}
                        onClick={onClose}
                        className="flex min-h-[42px] w-full items-center justify-center rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                      >
                        Verify Email Now (Dev Mode)
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => switchMode("login")}
                      className="min-h-[42px] w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                    >
                      Continue to Sign in
                    </button>
                  </div>
                ) : (
                  <div className="mt-4">
                    <GoogleSignInButton returnUrl={oauthReturnUrl} onError={setError} />
                    <div className="my-3 flex items-center gap-3">
                      <div className="h-px flex-1 bg-[var(--border)]" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        or with email
                      </span>
                      <div className="h-px flex-1 bg-[var(--border)]" />
                    </div>

                    <form onSubmit={handleRegisterSubmit} className="space-y-3">
                    <div>
                      <label
                        htmlFor="dialog-reg-name"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
                      >
                        Full name
                      </label>
                      <input
                        id="dialog-reg-name"
                        type="text"
                        required
                        autoFocus
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Sankalp Sharma"
                        className="mt-1 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="dialog-reg-email"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
                      >
                        Email
                      </label>
                      <input
                        id="dialog-reg-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="mt-1 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="dialog-reg-password"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
                      >
                        Password
                      </label>
                      <input
                        id="dialog-reg-password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="mt-1 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    {error && (
                      <p
                        role="alert"
                        className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs text-[var(--danger-text)]"
                      >
                        {error}
                      </p>
                    )}

                      <div className="pt-1">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="min-h-[44px] w-full rounded-[10px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                        >
                          {submitting ? "Creating account..." : "Create account"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>

              <p className="mt-3 border-t border-[var(--border)] pt-3 text-center text-[11px] text-[var(--muted)]">
                7-day free trial · 100 MB vault · Cancel anytime
              </p>
            </div>
          )}
      </div>
    </div>
  );
}
