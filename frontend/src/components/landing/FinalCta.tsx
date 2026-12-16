import Link from "next/link";

export function FinalCta() {
  return (
    <section className="py-8 sm:py-10">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10">
        <div className="scroll-reveal shadow-classic-hero flex flex-col items-center rounded-[22px] sm:rounded-[24px] border border-[#D4A359]/40 bg-[var(--featured-bg)] px-5 py-10 sm:px-8 sm:py-12 text-center text-[#F2EFE9]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4A359]">
            Begin Today
          </p>
          <h2 className="mt-3 font-serif text-[clamp(1.55rem,1.15rem+1.6vw,2.25rem)] font-semibold text-[#F2EFE9]">
            Your next book is one shelf away
          </h2>
          <p className="mt-2 max-w-md text-[15px] text-[#C5D1CA]">
            Open your Reading Desk, browse the 3D oak bookcase, and upload your first PDF, EPUB, or
            TXT in under a minute.
          </p>

          <Link
            href="/dashboard"
            className="mt-7 inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center rounded-[12px] bg-[#D4A359] px-7 text-[15px] font-semibold text-[#101512] shadow-[0_6px_18px_rgba(212,163,89,0.28)] hover:bg-[#E0B572]"
          >
            Open Reading Desk
          </Link>
        </div>
      </div>
    </section>
  );
}
