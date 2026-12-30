"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SankalpLogo } from "@/components/SankalpLogo";
import { ensureAuthSession, getAuthSnapshot } from "@/lib/api";

const INITIAL_REDIRECT_KEY = "sr_initial_redirect_done";

export function allowHomeNavigation() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(INITIAL_REDIRECT_KEY, "1");
    document.documentElement.removeAttribute("data-pending-auth-redirect");
  } catch {
    // Ignore storage errors
  }
}

export function LandingAuthRedirect() {
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof document === "undefined") return false;
    try {
      if (window.sessionStorage.getItem(INITIAL_REDIRECT_KEY) === "1") {
        return false;
      }
    } catch {
      // Ignore storage errors
    }
    return document.documentElement.getAttribute("data-pending-auth-redirect") === "1";
  });

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(INITIAL_REDIRECT_KEY) === "1") {
        document.documentElement.removeAttribute("data-pending-auth-redirect");
        return;
      }
    } catch {
      // Ignore storage errors
    }

    let active = true;
    const snap = getAuthSnapshot();
    if (snap.user) {
      allowHomeNavigation();
      router.replace("/dashboard");
      return;
    }

    ensureAuthSession().then((session) => {
      if (!active) return;
      if (session?.accessToken) {
        allowHomeNavigation();
        router.replace("/dashboard");
      } else {
        document.documentElement.removeAttribute("data-pending-auth-redirect");
        setShowSplash(false);
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  if (!showSplash) return null;

  return (
    <div className="fixed inset-0 z-[200] flex min-h-dvh w-full flex-col items-center justify-center gap-5 bg-[var(--bg)] px-4 text-[var(--text)]">
      <SankalpLogo size={54} />
      <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--muted)]">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]"
        />
        <span>Opening your reading desk...</span>
      </div>
    </div>
  );
}
