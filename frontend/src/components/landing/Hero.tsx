import Link from "next/link";

export function Hero() {
  return (
    <section className="py-8 sm:py-10">
      <div className="panel-enter shadow-classic-hero mx-auto w-[82%] max-w-[1600px] rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-6 py-10 sm:px-12 sm:py-14 max-[860px]:w-[calc(100%-32px)] max-[860px]:px-5">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
              Your Private Reading Desk
            </p>
            <h1 className="mt-3 font-serif text-[34px] sm:text-[48px] font-semibold leading-[1.12] tracking-tight text-[var(--text)]">
              Read it once. Remember it for good.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] sm:text-[16px] leading-relaxed text-[var(--muted)]">
              Upload your own books and documents, highlight what matters in quiet focus, and let
              Sankalp Reader bring every insight back before it fades.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="shadow-classic-card inline-flex min-h-[46px] items-center justify-center rounded-[12px] bg-[var(--accent)] px-6 text-[14px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                Open Study Desk
              </Link>
              <a
                href="#features"
                className="inline-flex min-h-[46px] items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-6 text-[14px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                See how it works
              </a>
            </div>

            <p className="mt-4 text-[13px] text-[var(--muted)]">
              7-day free trial · 100 MB private storage · No credit card required.
            </p>
          </div>

          <div className="relative">
            <div className="photo-zoom shadow-classic-photo overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface-2)]">
              <img
                src="/images/hero-desk.jpg"
                alt="Classic dark walnut reading desk with open book, fountain pen, and warm desk lamp"
                className="h-auto w-full object-cover aspect-[4/3]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
