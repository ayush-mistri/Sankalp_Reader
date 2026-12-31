import Link from "next/link";
import type { Metadata } from "next";
import { Mail, Scale } from "lucide-react";
import { SankalpLogo } from "@/components/SankalpLogo";
import { BackButton } from "@/components/ui/BackButton";

export const metadata: Metadata = {
  title: "Terms of Service — Sankalp Reader",
  description: "Terms of Service, acceptable use, and copyright policy for Sankalp Reader.",
};

export default function TermsPage() {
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
              <Scale className="h-3.5 w-3.5" />
              Legal &amp; Service Agreement
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">
              Terms of Service
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Effective Date: December 2026 &middot; Last Updated: December 2026
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Welcome to Sankalp Reader. By accessing or using our website, reading workspace, or
              related services (collectively, the &ldquo;Service&rdquo;), you agree to be bound by
              these Terms of Service (&ldquo;Terms&rdquo;). If you do not agree to these Terms,
              please do not use the Service.
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              1. Nature of the Service
            </h2>
            <p>
              Sankalp Reader is a personal digital reading desk and private bookshelf application
              designed to help you organize, read, highlight, and track progress across your own
              PDF, EPUB, and TXT documents. Sankalp Reader does not sell, license, publish, or
              distribute third-party books or copyrighted publications. You are solely responsible
              for the files you upload and manage within your private vault.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              2. Eligibility &amp; Account Responsibilities
            </h2>
            <p>
              To access cloud-synced libraries, highlights, and reading statistics, you must create
              an account using a valid email address or supported third-party authentication. You
              agree to provide accurate account information, maintain the confidentiality of your
              login credentials, and accept responsibility for all activities that occur under your
              account. Please notify us immediately if you suspect any unauthorized access.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              3. User Content, Ownership &amp; Copyright Compliance
            </h2>
            <p>
              You retain full ownership and all intellectual property rights to the documents,
              highlights, notes, and metadata you upload or create on Sankalp Reader. We claim no
              ownership over your files and do not use your private uploads to train artificial
              intelligence models or display advertisements.
            </p>
            <p>
              By uploading or storing any file in your vault, you represent and warrant that you
              own the content, hold a valid license, or otherwise have lawful permission to possess
              and read that material for personal or educational use. You agree not to use the
              Service to host, share, or redistribute pirated, infringing, unlawful, or malicious
              content.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              4. Storage Quotas &amp; Acceptable Use
            </h2>
            <p>
              Free private vaults include 50 MB of cloud storage, with a maximum file size of
              20 MB per uploaded book (plus a 7-day Pro feature trial for new accounts). Paid plans
              are one-time passes with no auto-renewal. When a trial or paid plan ends, your
              highlights and notes stay safe; if your vault exceeds 50 MB, you receive a 7-day
              grace window to export/download your books, delete unused files under 50 MB, or renew
              Pro before excess files above 50 MB may be cleared.
            </p>
            <p>
              Refunds are provided for duplicate charges, failed activations, unresolved technical
              issues, or within 7 days of a first-time purchase by writing to{" "}
              <a
                href="mailto:sankalpreader03@gmail.com"
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                sankalpreader03@gmail.com
              </a>
              .
            </p>
            <p>
              You agree not to misuse the Service, attempt to bypass storage or rate limits, probe
              or disrupt our infrastructure, or engage in automated scraping or abuse that degrades
              reliability for other users.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              5. Service Availability, Suspension &amp; Termination
            </h2>
            <p>
              We strive to keep Sankalp Reader reliable and accessible, but we may occasionally
              perform maintenance, update features, or modify storage and plan offerings. We reserve
              the right to suspend or terminate accounts that violate these Terms, infringe
              third-party rights, or pose security risks to the platform.
            </p>
            <p>
              You may export your profile and library metadata or permanently delete your account
              and all associated files at any time from{" "}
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
              6. Platform Intellectual Property
            </h2>
            <p>
              All software, interface design, branding, logos, typography systems, and visual
              elements of Sankalp Reader (excluding user-uploaded content) are the exclusive
              property of Sankalp Reader and are protected by applicable copyright and trademark
              laws. You may not copy, reverse engineer, or redistribute any part of the platform
              without prior written consent.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              7. Disclaimer of Warranties &amp; Limitation of Liability
            </h2>
            <p>
              The Service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
              basis without warranties of any kind, whether express or implied, including implied
              warranties of merchantability, fitness for a particular purpose, or non-infringement.
              While we take reasonable care to safeguard your data, we recommend keeping personal
              backups of important documents. To the maximum extent permitted by law, Sankalp
              Reader shall not be liable for any indirect, incidental, special, or consequential
              damages arising out of or related to your use of the Service.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              8. Changes to These Terms
            </h2>
            <p>
              We may update these Terms from time to time to reflect improvements to the Service or
              legal requirements. When material changes are made, we will update the &ldquo;Last
              Updated&rdquo; date above. Your continued use of Sankalp Reader after any update
              constitutes acceptance of the revised Terms.
            </p>
          </section>

          <section className="space-y-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-sm text-[var(--muted)]">
            <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-[var(--text)]">
              <Mail className="h-4 w-4 text-[var(--accent)]" />
              9. Support, Copyright &amp; Legal Inquiries
            </h2>
            <p>
              For account support, copyright or takedown notices, or questions regarding these
              Terms, please contact us at{" "}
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
