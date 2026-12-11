"use client";

import { Download, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface QuoteCardStudioProps {
  text: string;
  bookTitle: string;
  onClose: () => void;
}

const CARD_STYLES = [
  { id: "study", label: "Dark Study", bg: "#101512", fg: "#F2EFE9", accent: "#D4A359" },
  { id: "forest", label: "Deep Forest", bg: "#182920", fg: "#F2EFE9", accent: "#43C284" },
  { id: "walnut", label: "Walnut", bg: "#2B211B", fg: "#F5EFE6", accent: "#D4A359" },
  { id: "ivory", label: "Archival Paper", bg: "#F4EFE6", fg: "#1C1915", accent: "#1B3B2B" },
  { id: "slate", label: "Slate Ink", bg: "#1E262C", fg: "#F2EFE9", accent: "#A4B0A8" },
];

export function QuoteCardStudio({ text, bookTitle, onClose }: QuoteCardStudioProps) {
  const [styleId, setStyleId] = useState("study");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStyle = CARD_STYLES.find((s) => s.id === styleId) ?? CARD_STYLES[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = (canvas.width = 800);
    const h = (canvas.height = 500);

    ctx.fillStyle = activeStyle.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = activeStyle.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    ctx.fillStyle = activeStyle.fg;
    ctx.font = "600 28px Georgia, serif";
    const words = `"${text}"`.split(" ");
    let line = "";
    let y = 130;
    const maxWidth = w - 120;

    for (const word of words) {
      const test = line + word + " ";
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line.trim(), 60, y);
        line = word + " ";
        y += 40;
        if (y > 360) break;
      } else {
        line = test;
      }
    }
    if (y <= 360) ctx.fillText(line.trim(), 60, y);

    ctx.fillStyle = activeStyle.accent;
    ctx.font = "600 18px sans-serif";
    ctx.fillText(`— ${bookTitle}`, 60, h - 80);

    ctx.font = "500 14px sans-serif";
    ctx.fillText("Sankalp Reader", w - 180, h - 55);
  }, [text, bookTitle, activeStyle]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "sankalp-quote-card.png";
    a.click();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4"
    >
      <div className="dialog-enter shadow-classic-hero w-full max-w-xl space-y-4 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-[var(--text)]">
            Quote Card Studio
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[8px] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          className="w-full rounded-[12px] border border-[var(--border)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {CARD_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStyleId(s.id)}
                className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${
                  styleId === s.id
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Download className="h-4 w-4" />
            Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}
