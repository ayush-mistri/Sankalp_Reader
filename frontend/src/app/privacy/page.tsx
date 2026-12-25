import Link from "next/link";
import type { Metadata } from "next";
import { Mail, ShieldCheck } from "lucide-react";
import { SankalpLogo } from "@/components/SankalpLogo";
import { BackButton } from "@/components/ui/BackButton";

export const metadata: Metadata = {
  title: "Privacy Policy — Sankalp Reader",
  description: "How Sankalp Reader protects your uploaded books, reading progress, and personal account data.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-[4.5rem] sm:min-h-[5.25rem] w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-7 lg:px-10">
          <Link
            href="/"
            className="inline-flex min-h-[44px] min-w-0 items-center text-[var(--text)]"
          >
            <SankalpLogo size={42} />
          </Link>
          <BackButton fallbackHref="/" label="Go back" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-3.5 py-8 sm:px-7 sm:py-12 lg:px-10">
        <article className="shadow-classic-card space-y-6 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10">
          <div className="border-b border-[var(--border)] pb-5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Privacy Commitment
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">
              Privacy Policy
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Effective Date: December 2026 &middot; Last Updated: December 2026
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Your reading life is personal. This Privacy Policy explains how Sankalp Reader
              collects, uses, stores, and protects your information when you visit our website or
              use your personal reading desk.
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              1. Your Books &amp; Reading Vault Stay Private
            </h2>
            <p>
              Sankalp Reader stores the PDF, EPUB, and TXT files you upload strictly for your own
              private reading vault. Files you upload are accessible only to your authenticated
              account via time-limited, private access links.
            </p>
            <p>
              We never sell or rent your personal data, never inject advertisements inside your
              books, never index or expose your private uploads publicly, and never use your
              documents, highlights, or notes to train artificial intelligence models.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              2. Information We Collect
            </h2>
            <p>
              When you create an account or sign in (via email or Google Sign-In), we collect only
              the information needed to operate and secure your reading workspace:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong className="text-[var(--text)]">Account details:</strong> your full name,
                email address, optional profile avatar URL, email verification status, and
                authentication records (such as securely hashed passwords or OAuth provider IDs).
              </li>
              <li>
                <strong className="text-[var(--text)]">Library &amp; reading data:</strong>{" "}
                uploaded book metadata (title, author, format, file size), storage usage count,
                highlights, reading progress, workspace preferences, and reading activity
                statistics.
              </li>
              <li>
                <strong className="text-[var(--text)]">Security &amp; session logs:</strong>{" "}
                refresh token records, IP/device session metadata, and verification tokens used to
                protect your account from unauthorized access.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              3. How We Use Your Information
            </h2>
            <p>We process your data solely to:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Authenticate your account and keep your sessions secure.</li>
              <li>Store your uploaded books and sync your highlights, shelves, and preferences across devices.</li>
              <li>Send essential transactional emails (such as email verification, password resets, and support replies).</li>
              <li>Enforce storage quotas, prevent abuse, and diagnose technical errors.</li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              4. Browser Storage &amp; Essential Cookies
            </h2>
            <p>
              We use essential browser storage and authentication tokens solely to keep you signed
              in, remember your theme and typography preferences, and cache active reading state for
              smooth performance. We do not use third-party advertising trackers or cross-site
              behavioral profiling cookies.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              5. Trusted Infrastructure &amp; Service Providers
            </h2>
            <p>
              We do not share your personal information with third parties except trusted
              infrastructure providers required to run the Service—such as cloud object storage,
              managed PostgreSQL hosting, Google OAuth (if you choose Google Sign-In), and
              transactional email delivery—each bound to process data only on our behalf. We may
              also disclose information if strictly required by applicable law.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              6. Data Security &amp; Retention
            </h2>
            <p>
              We protect your data in transit using HTTPS encryption, hash passwords with
              industry-standard algorithms, and isolate stored files per account. We retain your
              account data and uploaded books for as long as your account remains active or until
              you choose to delete them.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              7. Your Rights: Export &amp; Account Deletion
            </h2>
            <p>
              You remain in full control of your data. Signed-in users can export a JSON copy of
              their profile and library metadata, delete individual books or highlights, or
              permanently delete their entire account and all uploaded files anytime from{" "}
              <Link
                href="/dashboard?section=profile"
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Profile
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              8. Updates to This Policy
            </h2>
            <p>
              We may revise this Privacy Policy periodically as the Service evolves. Any updates
              will be reflected by the &ldquo;Last Updated&rdquo; date at the top of this page.
            </p>
          </section>

          <section className="space-y-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm text-[var(--muted)]">
            <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[var(--text)]">
              <Mail className="h-4 w-4 text-[var(--accent)]" />
              9. Contact Regarding Privacy
            </h2>
            <p>
              Questions, data requests, or privacy concerns? Write to us anytime at{" "}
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
