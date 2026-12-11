"use client";

import { useEffect, useMemo, useRef, useState } from "react";

interface ShelfRowConfig {
  enabled?: boolean;
  spineWidthMobile: number;
  spineWidthDesktop: number;
  gap: number;
  innerPadding?: number;
  defaultPerRow?: number;
}

/** Measures shelf container width and chunks spines onto next wooden shelf rows cleanly. */
export function useShelfRows<T>(items: T[], config: ShelfRowConfig) {
  const {
    enabled = true,
    spineWidthMobile,
    spineWidthDesktop,
    gap,
    innerPadding = 16,
    defaultPerRow = 8,
  } = config;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      setContainerWidth(el.clientWidth);
    };
    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled]);

  const rows = useMemo(() => {
    if (items.length === 0) return [[]] as T[][];
    const perRow =
      containerWidth === null
        ? Math.max(2, Math.min(defaultPerRow, items.length))
        : (() => {
            const spineW = containerWidth < 640 ? spineWidthMobile : spineWidthDesktop;
            return Math.max(2, Math.floor((containerWidth - innerPadding + gap) / (spineW + gap)));
          })();

    const result: T[][] = [];
    for (let i = 0; i < items.length; i += perRow) {
      result.push(items.slice(i, i + perRow));
    }
    return result;
  }, [items, containerWidth, spineWidthMobile, spineWidthDesktop, gap, innerPadding, defaultPerRow]);

  return { containerRef, rows };
}
