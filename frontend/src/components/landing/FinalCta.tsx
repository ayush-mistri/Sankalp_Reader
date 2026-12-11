import Link from "next/link";

export function FinalCta() {
  return (
    <section className="py-10">
      <div className="scroll-reveal shadow-classic-hero mx-auto flex w-[82%] max-w-[1600px] flex-col items-center rounded-[24px] border border-[#D4A359]/40 bg-[var(--featured-bg)] px-6 py-12 text-center text-[#F2EFE9] max-[860px]:w-[calc(100%-32px)]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4A359]">
          Begin Today
        </p>
        <h2 className="mt-3 font-serif text-[28px] sm:text-[36px] font-semibold text-[#F2EFE9]">
          Your next book deserves better notes
        </h2>
        <p className="mt-2 max-w-md text-[15px] text-[#A4B0A8]">
          Open your reading desk and upload your first book in less than a minute.
        </p>

        <Link
          href="/dashboard"
          className="mt-7 inline-flex min-h-[46px] items-center justify-center rounded-[12px] bg-[#D4A359] px-7 text-[15px] font-semibold text-[#101512] shadow-[0_6px_18px_rgba(212,163,89,0.28)] hover:bg-[#E0B572]"
        >
          Open Study Desk
        </Link>
      </div>
    </section>
  );
}
