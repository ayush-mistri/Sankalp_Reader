const STEPS = [
  {
    num: "I",
    title: "Upload",
    text: "Add a PDF, EPUB, or TXT. It stays encrypted and private to your vault.",
  },
  {
    num: "II",
    title: "Highlight",
    text: "Mark ideas, quotes, doubts, and to-dos right in the margin as you read.",
  },
  {
    num: "III",
    title: "Revise",
    text: "Review a handful of spaced flashcards each morning so nothing is forgotten.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="py-10">
      <div className="mx-auto w-[82%] max-w-[1600px] max-[860px]:w-full max-[860px]:px-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
          Three Steps
        </p>
        <h2 className="mt-2 font-serif text-[28px] sm:text-[34px] font-semibold tracking-tight text-[var(--text)]">
          From first page to lasting memory
        </h2>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <div
              key={step.num}
              className="scroll-reveal hover-lift shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6"
            >
              <span className="font-serif text-3xl font-bold text-[var(--eyebrow)]">{step.num}</span>
              <h3 className="mt-3 font-serif text-[20px] font-semibold text-[var(--text)]">
                {step.title}
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--muted)]">{step.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
