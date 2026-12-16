import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { SankalpLogo } from "@/components/SankalpLogo";

export const metadata: Metadata = {
  title: "Privacy Policy — Sankalp Reader",
  description: "How Sankalp Reader protects your uploaded books, reading progress, and personal account data.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1000px] items-center justify-between gap-3 px-4 sm:px-7">
          <Link href="/" className="inline-flex items-center">
            <SankalpLogo compact size={38} />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[820px] px-4 py-8 sm:px-7 sm:py-12">
        <article className="shadow-classic-card space-y-6 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10">
          <div className="border-b border-[var(--border)] pb-5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Privacy Commitment
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Privacy Policy</h1>
            <p className="mt-1 text-xs text-[var(--muted)]">Last updated: December 2026</p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              1. Your Books Stay Private
            </h2>
            <p>
              Sankalp Reader stores the PDF, EPUB, and TXT files you upload strictly for your own
              personal reading vault. When browsing as a guest, files and reading progress remain
              stored locally in your browser (IndexedDB and localStorage). When signed in, your
              library metadata and files are stored privately for your account alone.
            </p>
            <p>
              We never sell your data, show advertisements inside your books, make private uploads
              publicly searchable, or use your uploaded documents to train AI models.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              2. Account Information We Collect
            </h2>
            <p>
              If you create an account with email or Google Sign-In, we store your name, email
              address, optional profile avatar URL, storage usage count, and security session records
              strictly to authenticate your session and sync your library.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              3. Export &amp; Account Deletion
            </h2>
            <p>
              Signed-in users can export a JSON copy of their profile and library metadata or
              permanently delete their account and uploaded books anytime from{" "}
              <Link href="/dashboard?section=settings" className="font-semibold text-[var(--accent)] hover:underline">
                Settings &amp; Preferences
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm text-[var(--muted)]">
            <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[var(--text)]">
              <Mail className="h-4 w-4 text-[var(--accent)]" />
              Contact Regarding Privacy
            </h2>
            <p>
              Questions or privacy requests? Write to us anytime at{" "}
              <a
                href="mailto:sankalpreader03@gmail.com"
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                sankalpreader03@gmail.com
              </a>
              .
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
