import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Mail, Scale } from "lucide-react";
import { SankalpLogo } from "@/components/SankalpLogo";

export const metadata: Metadata = {
  title: "Terms of Service — Sankalp Reader",
  description: "Terms of Service, acceptable use, and copyright policy for Sankalp Reader.",
};

export default function TermsPage() {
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
              <Scale className="h-3.5 w-3.5" />
              Service Agreement
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">
              Terms of Service
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">Last updated: December 2026</p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              1. Personal Reading Desk
            </h2>
            <p>
              Sankalp Reader is a personal digital reading desk and private bookshelf tool. We do
              not sell, distribute, or host third-party books—you bring and manage your own PDF,
              EPUB, and TXT files.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              2. Content Responsibility &amp; Copyright
            </h2>
            <p>
              You retain ownership of all documents you upload. By storing a file in your vault, you
              confirm that you hold personal reading rights, ownership, or educational permission for
              that material and will not use the service to redistribute copyrighted works.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              3. Accounts &amp; Storage Limits
            </h2>
            <p>
              Free private vaults include 100 MB of storage (up to 25 MB per file). If you reach
              your storage limit, existing books remain readable and you can free space by
              permanently removing items from Trash.
            </p>
          </section>

          <section className="space-y-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm text-[var(--muted)]">
            <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[var(--text)]">
              <Mail className="h-4 w-4 text-[var(--accent)]" />
              Support &amp; Copyright Inquiries
            </h2>
            <p>
              For support, takedown notices, or legal inquiries, contact{" "}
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
