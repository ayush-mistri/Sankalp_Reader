"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

const FAQS = [
  {
    q: "Can anyone else see my books?",
    a: "No. Files are private to your account and only you can open them. Notes can be shared only as quote cards you choose to create.",
  },
  {
    q: "Which file types work?",
    a: "PDF, EPUB and TXT at launch. DOCX, PPTX and MOBI are planned.",
  },
  {
    q: "Do you sell books?",
    a: "No. You bring your own files, and we do not host or share copyrighted books.",
  },
  {
    q: "What happens if I hit my storage limit?",
    a: "You can still read and take notes on everything you have. To add more files, delete some or upgrade.",
  },
  {
    q: "Is there an app?",
    a: "Sankalp Reader installs from your browser on phone and desktop, and cached books open offline.",
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-10">
      <div className="scroll-reveal shadow-classic-card mx-auto w-[82%] max-w-[1600px] rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 max-[860px]:w-[calc(100%-32px)] max-[860px]:px-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
          FAQ
        </p>
        <h2 className="mt-2 font-serif text-[28px] sm:text-[34px] font-semibold tracking-tight text-[var(--text)]">
          Questions, answered
        </h2>

        <div className="mt-6 divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex min-h-[52px] w-full items-center justify-between gap-4 py-4 text-left"
                >
                  <span className="font-serif text-[18px] font-semibold text-[var(--text)]">
                    {item.q}
                  </span>
                  {isOpen ? (
                    <Minus className="h-4 w-4 shrink-0 text-[var(--eyebrow)]" strokeWidth={2} />
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 text-[var(--eyebrow)]" strokeWidth={2} />
                  )}
                </button>
                {isOpen && (
                  <p className="panel-enter pb-4 text-[15px] leading-relaxed text-[var(--muted)]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
