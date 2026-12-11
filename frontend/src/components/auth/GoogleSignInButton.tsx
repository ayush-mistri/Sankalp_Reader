"use client";

import { useState } from "react";

interface GoogleSignInButtonProps {
  returnUrl?: string;
  errorPath?: string;
  label?: string;
  variant?: "theme" | "classic";
  onError?: (message: string) => void;
}

interface ProvidersResponse {
  google?: {
    enabled?: boolean;
  };
}

export function GoogleSignInButton({
  returnUrl,
  errorPath,
  label = "Continue with Google",
  variant = "theme",
  onError,
}: GoogleSignInButtonProps) {
  const [connecting, setConnecting] = useState(false);

  async function handleGoogleLogin() {
    setConnecting(true);
    try {
      const res = await fetch("/api/auth/providers", {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) {
        onError?.(
          "Sign-in server is unreachable right now. Make sure the backend API is running."
        );
        setConnecting(false);
        return;
      }

      const data = (await res.json()) as ProvidersResponse;
      if (!data.google?.enabled) {
        onError?.(
          "Google Sign-In is not configured yet. Add GoogleAuth ClientId and ClientSecret in backend settings."
        );
        setConnecting(false);
        return;
      }

      const currentPath =
        typeof window !== "undefined" ? window.location.pathname : "/dashboard";
      const targetReturn =
        returnUrl ?? (currentPath === "/" ? "/dashboard" : currentPath);
      const targetError = errorPath ?? currentPath;

      const url = new URL("/api/auth/oauth/google", window.location.origin);
      url.searchParams.set("returnUrl", targetReturn);
      url.searchParams.set("errorPath", targetError);
      window.location.assign(url.toString());
    } catch {
      onError?.(
        "Could not connect to the sign-in server. Make sure the backend API is running."
      );
      setConnecting(false);
    }
  }

  const className =
    variant === "classic"
      ? "inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-[#d8cdbc] bg-white px-4 py-2.5 text-sm font-semibold text-[#1f1a17] shadow-sm transition-colors hover:border-[#b45309] hover:bg-[#faf6ee] disabled:cursor-not-allowed disabled:opacity-60"
      : "inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <button
      type="button"
      onClick={handleGoogleLogin}
      disabled={connecting}
      className={className}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
      <span>{connecting ? "Connecting to Google..." : label}</span>
    </button>
  );
}
