"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

const FAQS = [
  {
    q: "Can anyone else see my books?",
    a: "No. Your uploaded files stay private to your own library vault and are never shared or used to train AI.",
  },
  {
    q: "Which file types work?",
    a: "PDF, EPUB, and TXT work seamlessly with comfortable reading layouts and crisp document rendering.",
  },
  {
    q: "Do you sell books?",
    a: "No. You bring your own books and documents—we never host, sell, or distribute copyrighted files.",
  },
  {
    q: "Can I organize books into folders and customize my dashboard?",
    a: "Yes. Every uploaded book stays on your main 3D oak shelf, and you can create custom folders to organize books by subject or exam. In Settings & Preferences, you can also customize your website font style and toggle optional dashboard cards and reader tools anytime.",
  },
  {
    q: "What happens if I hit my storage limit?",
    a: "You can still open and read every book already in your vault. To upload more files, delete old ones from Trash or upgrade your storage.",
  },
  {
    q: "Does my reading progress follow me?",
    a: "Yes. Your current page, reading progress, and daily goals stay synced whenever you return to Sankalp Reader.",
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-8 sm:py-10">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10">
        <div className="scroll-reveal shadow-classic-card rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-8 lg:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
            FAQ
          </p>
          <h2 className="mt-2 font-serif text-[clamp(1.5rem,1.1rem+1.5vw,2.15rem)] font-semibold tracking-tight text-[var(--text)]">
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
      </div>
    </section>
  );
}
