"use client";

import { useEffect } from "react";

export function ScrollRevealObserver() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const elements = Array.from(document.querySelectorAll<HTMLElement>(".scroll-reveal"));
    if (elements.length === 0) return;

    const cleanups: number[] = [];

    const revealElement = (el: HTMLElement) => {
      if (el.dataset.scrollReveal === "hidden") {
        el.dataset.scrollReveal = "shown";
        const tid = window.setTimeout(() => {
          delete el.dataset.scrollReveal;
        }, 420);
        cleanups.push(tid);
      } else {
        delete el.dataset.scrollReveal;
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          revealElement(target);
          observer.unobserve(target);
        }
      },
      {
        rootMargin: "120px 0px 120px 0px",
        threshold: 0.01,
      }
    );

    const vh = window.innerHeight;
    for (const el of elements) {
      const rect = el.getBoundingClientRect();
      // Only defer elements strictly below the current viewport (never hide above/current anchor targets)
      if (rect.top >= vh * 0.98) {
        el.dataset.scrollReveal = "hidden";
        observer.observe(el);
      }
    }

    const revealUpToHash = (hash: string) => {
      const targetId = hash.startsWith("#") ? hash.slice(1) : hash;
      const targetEl = targetId ? document.getElementById(targetId) : null;
      const targetTop = targetEl ? targetEl.getBoundingClientRect().top : Infinity;
      for (const el of elements) {
        if (el.dataset.scrollReveal !== "hidden") continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= Math.max(window.innerHeight, targetTop + window.innerHeight)) {
          revealElement(el);
          observer.unobserve(el);
        }
      }
    };

    const handleHashJump = () => revealUpToHash(window.location.hash);

    const handleAnchorClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest('a[href^="#"]');
      const href = anchor?.getAttribute("href");
      if (href && href.length > 1) {
        revealUpToHash(href);
      }
    };

    window.addEventListener("hashchange", handleHashJump);
    document.addEventListener("click", handleAnchorClick);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", handleHashJump);
      document.removeEventListener("click", handleAnchorClick);
      for (const tid of cleanups) {
        window.clearTimeout(tid);
      }
      for (const el of elements) {
        delete el.dataset.scrollReveal;
      }
    };
  }, []);

  return null;
}
