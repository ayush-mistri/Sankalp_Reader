"use client";

import { MailCheck, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { SankalpLogo } from "@/components/SankalpLogo";
import { apiFetch, setAuthSession } from "@/lib/api";
import { useScrollLock } from "@/lib/useScrollLock";
import type { AuthResponse } from "@/lib/types";

interface RegisterResponse {
  message: string;
  pendingToken: string;
  devOtpCode?: string | null;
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
  useScrollLock(open);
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
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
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
    setVerifyNotice(null);
    setOtpCode("");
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

  async function handleVerifyCodeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!registerResult?.pendingToken) return;
    const cleanCode = otpCode.replace(/\D/g, "").slice(0, 6);
    if (cleanCode.length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }

    setError(null);
    setVerifyingCode(true);
    try {
      const auth = await apiFetch<AuthResponse>(
        "/api/auth/verify-email-code",
        {
          method: "POST",
          body: JSON.stringify({
            pendingToken: registerResult.pendingToken,
            code: cleanCode,
          }),
        },
        false
      );
      setAuthSession(auth.accessToken, auth.user);
      onClose();
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setVerifyingCode(false);
    }
  }

  async function handleResendCode() {
    setError(null);
    setVerifyNotice(null);
    setResendingCode(true);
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
      setOtpCode("");
      setVerifyNotice("A new 6-digit code has been sent to your email.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend code.");
    } finally {
      setResendingCode(false);
    }
  }

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
    setVerifyNotice(null);
    setOtpCode("");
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
        className="dialog-enter shadow-classic-hero flex w-full max-w-md max-h-[92dvh] cursor-default flex-col overflow-y-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] sm:min-h-[560px] sm:p-7"
      >
          <div className="flex shrink-0 items-start justify-between gap-3">
            <SankalpLogo size={40} />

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

                  {verifyNotice && (
                    <p className="rounded-[10px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-3.5 py-2 text-xs font-medium text-[var(--accent)]">
                      {verifyNotice}
                    </p>
                  )}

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
                {!registerResult && (
                  <div className="text-center">
                    <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
                      Begin your library
                    </h2>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Try every feature free for 7 days with a 100 MB vault.
                    </p>
                  </div>
                )}

                {contextNotice && !registerResult && (
                  <p className="mt-3 rounded-[10px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-3.5 py-2 text-center text-xs text-[var(--text)]">
                    {contextNotice}
                  </p>
                )}

                {registerResult ? (
                  <form onSubmit={handleVerifyCodeSubmit} className="space-y-4 text-center">
                    <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-[var(--accent)]/35 bg-[var(--surface-2)] text-[var(--accent)]">
                      <MailCheck className="h-6 w-6" strokeWidth={1.75} />
                    </div>

                    <div>
                      <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
                        Verify your email
                      </h2>
                      <p className="mt-1.5 text-xs text-[var(--muted)]">
                        Enter the 6-digit verification code sent to{" "}
                        <span className="font-semibold text-[var(--text)]">{email}</span>.
                      </p>
                    </div>

                    <div className="text-left">
                      <label
                        htmlFor="dialog-verify-code"
                        className="block text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        id="dialog-verify-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoFocus
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000"
                        className="mt-1.5 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.45em] text-[var(--text)] placeholder:text-[var(--muted)]/40 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                      Your account will be created once you verify this code. Check your spam
                      folder if you don&apos;t see the email.
                    </p>

                    {verifyNotice && (
                      <p className="rounded-[10px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-3.5 py-2 text-xs font-medium text-[var(--accent)]">
                        {verifyNotice}
                      </p>
                    )}

                    {error && (
                      <p
                        role="alert"
                        className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs text-[var(--danger-text)]"
                      >
                        {error}
                      </p>
                    )}

                    {registerResult.devOtpCode && (
                      <button
                        type="button"
                        onClick={() => setOtpCode(registerResult.devOtpCode ?? "")}
                        className="w-full cursor-pointer rounded-[10px] border border-dashed border-[var(--accent)]/50 bg-[var(--surface-2)] px-3 py-2 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
                      >
                        Fill Dev Code ({registerResult.devOtpCode})
                      </button>
                    )}

                    <div className="space-y-2 pt-1">
                      <button
                        type="submit"
                        disabled={verifyingCode || otpCode.length !== 6}
                        className="min-h-[44px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                      >
                        {verifyingCode ? "Verifying & Creating Account..." : "Verify & Create Account"}
                      </button>

                      <div className="flex items-center justify-between pt-1 text-[11px]">
                        <button
                          type="button"
                          disabled={resendingCode}
                          onClick={() => void handleResendCode()}
                          className="cursor-pointer font-semibold text-[var(--accent)] hover:underline disabled:opacity-50"
                        >
                          {resendingCode ? "Sending..." : "Resend code"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRegisterResult(null);
                            setOtpCode("");
                            setVerifyNotice(null);
                            setError(null);
                          }}
                          className="cursor-pointer font-medium text-[var(--muted)] hover:text-[var(--text)]"
                        >
                          Use a different email
                        </button>
                      </div>
                    </div>
                  </form>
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

                    {verifyNotice && (
                    <p className="rounded-[10px] border border-[var(--accent)]/40 bg-[var(--surface-2)] px-3.5 py-2 text-xs font-medium text-[var(--accent)]">
                      {verifyNotice}
                    </p>
                  )}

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
                7-day all-feature trial (100 MB) · Unlock 5 GB from ₹99/mo
              </p>
            </div>
          )}
      </div>
    </div>
  );
}
