"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ensureAuthSession, getAuthSnapshot } from "@/lib/api";

const INITIAL_REDIRECT_KEY = "sr_initial_redirect_done";

export function allowHomeNavigation() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(INITIAL_REDIRECT_KEY, "1");
  } catch {
    // Ignore storage errors
  }
}

export function LandingAuthRedirect() {
  const router = useRouter();

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(INITIAL_REDIRECT_KEY) === "1") {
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
      if (active && session?.accessToken) {
        allowHomeNavigation();
        router.replace("/dashboard");
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  return null;
}
