import { Bookmark, Eye, Upload } from "lucide-react";

const STEPS = [
  {
    num: "I",
    title: "Upload your library",
    icon: Upload,
    text: "Drop any PDF, EPUB, or TXT file into your private 100 MB vault with automatic cover & page previews.",
  },
  {
    num: "II",
    title: "Browse & preview",
    icon: Eye,
    text: "Explore your 3D solid-wood oak bookcase and click any book spine to preview its cover and opening page.",
  },
  {
    num: "III",
    title: "Read & resume seamlessly",
    icon: Bookmark,
    text: "Switch cleanly between Slides, Scroll, or PDF Page View—with Search, Dictionary, Read Aloud, and Silk Ribbon auto-resume.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="py-8 sm:py-10">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
          Three Steps
        </p>
        <h2 className="mt-2 font-serif text-[clamp(1.5rem,1.1rem+1.5vw,2.15rem)] font-semibold tracking-tight text-[var(--text)]">
          From upload to calm reading in seconds
        </h2>

        <div className="mt-6 grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className={`scroll-reveal hover-lift shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 ${
                  idx === 1 ? "card-stagger-1" : idx === 2 ? "card-stagger-2 sm:col-span-2 lg:col-span-1" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-serif text-3xl font-bold text-[var(--eyebrow)]">{step.num}</span>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
                    <Icon className="h-4 w-4" strokeWidth={1.85} />
                  </span>
                </div>
                <h3 className="mt-3 font-serif text-[20px] font-semibold text-[var(--text)]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--muted)]">{step.text}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
