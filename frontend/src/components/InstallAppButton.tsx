"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SankalpLogo } from "@/components/SankalpLogo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let cachedInstallPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    cachedInstallPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn());
  });
  window.addEventListener("appinstalled", () => {
    cachedInstallPrompt = null;
    promptListeners.forEach((fn) => fn());
  });
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function InstallAppButton() {
  const [mounted, setMounted] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const sync = () => {
      setInstalled(isStandaloneMode());
      setCanPrompt(Boolean(cachedInstallPrompt));
    };

    const timer = window.setTimeout(() => {
      setMounted(true);
      setIsIos(/iphone|ipad|ipod/i.test(window.navigator.userAgent));
      sync();
    }, 0);

    promptListeners.add(sync);
    return () => {
      window.clearTimeout(timer);
      promptListeners.delete(sync);
    };
  }, []);

  if (!mounted || installed) return null;

  function handleOpenDialog() {
    setShowHelpModal(true);
  }

  async function handleTriggerInstall() {
    if (!cachedInstallPrompt) return;
    const promptEvent = cachedInstallPrompt;
    cachedInstallPrompt = null;
    setCanPrompt(false);
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") {
      setInstalled(true);
      setShowHelpModal(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpenDialog}
        aria-label="Install Sankalp Reader app"
        title="Install Sankalp Reader app"
        className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] transition-colors hover:border-[var(--accent)]"
      >
        <Download className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.85} />
      </button>

      {showHelpModal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Sankalp Reader App"
            onClick={() => setShowHelpModal(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2.5">
                  <SankalpLogo compact size={32} />
                </div>
                <button
                  type="button"
                  onClick={() => setShowHelpModal(false)}
                  aria-label="Close"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <h3 className="font-serif text-base font-semibold text-[var(--text)]">
                Install Sankalp Reader App
              </h3>

              {canPrompt ? (
                <>
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    Add <strong className="text-[var(--text)]">Sankalp Reader</strong> to your
                    device for quick, full-screen access without browser bars.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleTriggerInstall()}
                    className="min-h-[40px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                  >
                    Install App
                  </button>
                </>
              ) : isIos ? (
                <>
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    In Safari, tap the{" "}
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                      <Share className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Share
                    </span>{" "}
                    button and choose{" "}
                    <strong className="text-[var(--text)]">Add to Home Screen</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowHelpModal(false)}
                    className="min-h-[38px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                  >
                    Got it
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    Open your browser menu (<strong className="text-[var(--text)]">⋮</strong>) or
                    click the install icon in the address bar and choose{" "}
                    <strong className="text-[var(--text)]">Install Sankalp Reader</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowHelpModal(false)}
                    className="min-h-[38px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                  >
                    Got it
                  </button>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
