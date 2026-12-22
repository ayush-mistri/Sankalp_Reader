"use client";

import { useEffect } from "react";

let activeLocks = 0;
let previousOverflow: string | null = null;
let previousOverscroll: string | null = null;

export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked || typeof document === "undefined") return;

    if (activeLocks === 0) {
      previousOverflow = document.body.style.overflow;
      previousOverscroll = document.body.style.overscrollBehavior;
      document.body.style.overflow = "hidden";
      document.body.style.overscrollBehavior = "none";
    }
    activeLocks += 1;

    return () => {
      activeLocks = Math.max(0, activeLocks - 1);
      if (activeLocks === 0 && typeof document !== "undefined") {
        document.body.style.overflow = previousOverflow ?? "";
        document.body.style.overscrollBehavior = previousOverscroll ?? "";
        previousOverflow = null;
        previousOverscroll = null;
      }
    };
  }, [locked]);
}
