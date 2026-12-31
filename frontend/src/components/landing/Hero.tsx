import Image from "next/image";
import Link from "next/link";
import { Bookmark, BookOpen, Headphones, Search } from "lucide-react";

export function Hero() {
  return (
    <section className="py-4 sm:py-9">
      <div className="mx-auto w-full max-w-[1440px] px-3.5 sm:px-7 lg:px-10">
        <div className="panel-enter shadow-classic-hero relative overflow-hidden rounded-[20px] sm:rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-4 py-6 sm:px-10 sm:py-12 lg:px-12 lg:py-14">
          {/* Subtle Warm Ambient Aura */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[var(--eyebrow)]/10 blur-3xl"
          />

          <div className="relative grid items-center gap-6 sm:gap-8 lg:gap-10 lg:grid-cols-[1.05fr_1fr]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
                  Private Reading Desk
                </span>
              </div>

              <h1 className="mt-3 sm:mt-4 font-serif text-[clamp(1.75rem,1.15rem+2.3vw,3.1rem)] font-semibold leading-[1.1] tracking-tight text-[var(--text)]">
                A quiet oak shelf for every book you love.
              </h1>

              <p className="mt-3 sm:mt-4 max-w-xl text-[14px] sm:text-[16px] leading-relaxed text-[var(--muted)]">
                A private library for your PDF, EPUB, and TXT books — organize into folders,
                resume instantly, track daily reading goals, and sharpen your focus across desktop
                and mobile.
              </p>

              <div className="mt-5 sm:mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <Link
                  href="/dashboard"
                  className="shadow-classic-card inline-flex min-h-[44px] sm:min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-[12px] bg-[var(--accent)] px-5 sm:px-6 text-[13px] sm:text-[14px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                >
                  <BookOpen className="h-4 w-4" strokeWidth={1.85} />
                  <span>Open Reading Desk</span>
                </Link>
                <a
                  href="#shelf"
                  className="inline-flex min-h-[44px] sm:min-h-[46px] w-full sm:w-auto items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-5 sm:px-6 text-[13px] sm:text-[14px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  Explore interactive shelf
                </a>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5 pt-2 sm:flex sm:flex-wrap sm:items-center sm:gap-5 text-[12px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Bookmark className="h-3.5 w-3.5 text-[#C85A5A]" />
                  <span>Instant resume</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Search className="h-3.5 w-3.5 text-[var(--eyebrow)]" />
                  <span>Fast search</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Headphones className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                  <span>Audio &amp; lookup</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
                  <span>Free 50 MB vault · 7-day Pro trial</span>
                </span>
              </div>
            </div>

            <div className="relative order-first lg:order-last mx-auto w-full max-w-[340px] sm:max-w-[460px] lg:max-w-none min-w-0">
              <div className="hero-image-enter photo-zoom shadow-classic-photo relative aspect-[16/10] sm:aspect-[4/3] w-full overflow-hidden rounded-[14px] sm:rounded-[18px] border border-[var(--border)] bg-[var(--surface-2)]">
                <Image
                  src="/images/hero-desk.jpg"
                  alt="Classic dark walnut reading desk with open book, fountain pen, and warm desk lamp"
                  fill
                  priority
                  sizes="(max-width: 640px) 340px, (max-width: 1024px) 460px, 48vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
