"use client";

import { CheckCircle2, ImagePlus, Lightbulb, Send, Trash2, X } from "lucide-react";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch, formatBytes } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";
import { useScrollLock } from "@/lib/useScrollLock";

const CATEGORIES = ["Feature Idea", "Bug Report", "UI / Design", "Other"] as const;
type SuggestionCategory = (typeof CATEGORIES)[number];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

interface AttachedScreenshot {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  dataUrl: string;
}

interface SuggestionDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SuggestionDialog({ open, onClose }: SuggestionDialogProps) {
  const { user } = useAuthSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<SuggestionCategory>("Feature Idea");
  const [editedEmail, setEditedEmail] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<AttachedScreenshot | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useScrollLock(open);

  const email = editedEmail ?? user?.email ?? "";

  function handleClose() {
    setSent(false);
    setError(null);
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSent(false);
        setError(null);
        onClose();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  function handleImageSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setError("Please choose a PNG, JPG, WEBP, or GIF image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Screenshot image must be 3 MB or smaller.");
      return;
    }

    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachment({
          fileName: file.name,
          contentType: file.type || "image/png",
          sizeBytes: file.size,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      setError("Please write at least 5 characters.");
      return;
    }

    setSending(true);
    setError(null);
    try {
      await apiFetch("/api/support/suggestion", {
        method: "POST",
        body: JSON.stringify({
          category,
          message: trimmed,
          email: email.trim() || undefined,
          name: user?.fullName || undefined,
          attachmentBase64: attachment?.dataUrl,
          attachmentFileName: attachment?.fileName,
          attachmentContentType: attachment?.contentType,
        }),
      });
      setSent(true);
      setMessage("");
      setAttachment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send suggestion.");
    } finally {
      setSending(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Send a suggestion"
        className="w-full max-w-[440px] max-h-[92vh] overflow-y-auto rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 text-[var(--text)] shadow-[var(--shadow-lift)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
              <Lightbulb className="h-4 w-4" strokeWidth={1.85} />
            </span>
            <div>
              <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                Suggest an Improvement
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Share an idea, request, or bug directly with us.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close suggestion dialog"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sent ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--accent)]" strokeWidth={1.75} />
            <h3 className="font-serif text-xl font-semibold text-[var(--text)]">
              Thank you for your feedback!
            </h3>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Your suggestion has been sent to our team. We read every note to improve Sankalp Reader.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-2 inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                Category
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`cursor-pointer rounded-[9px] border px-2 py-2 text-[11px] font-semibold transition-colors ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="suggestion-email"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]"
              >
                Your Email <span className="font-normal normal-case text-[var(--muted)]">(optional, for reply)</span>
              </label>
              <input
                id="suggestion-email"
                type="email"
                value={email}
                onChange={(e) => setEditedEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="suggestion-message"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]"
              >
                Your Suggestion
              </label>
              <textarea
                id="suggestion-message"
                rows={4}
                maxLength={2000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what feature you'd love to see or what we can improve..."
                className="w-full resize-none rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
              />
              <p className="mt-1 text-right font-mono text-[10px] text-[var(--muted)] tabular-nums">
                {message.length}/2000
              </p>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleImageSelect}
                className="hidden"
              />
              {attachment ? (
                <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={attachment.dataUrl}
                      alt="Screenshot preview"
                      className="h-11 w-11 shrink-0 rounded-[8px] border border-[var(--border)] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text)]">
                        {attachment.fileName}
                      </p>
                      <p className="font-mono text-[10px] text-[var(--muted)]">
                        {formatBytes(attachment.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    aria-label="Remove attached image"
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--danger-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs font-medium text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                >
                  <ImagePlus className="h-4 w-4 text-[var(--accent)]" />
                  <span>Attach screenshot / image (optional, max 3 MB)</span>
                </button>
              )}
            </div>

            {error && (
              <p className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger-text)]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? "Sending..." : "Send Suggestion"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
