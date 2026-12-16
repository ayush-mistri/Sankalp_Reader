"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState } from "react";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useAuthSession } from "@/lib/useAuthSession";
import type { BillingPlanId } from "@/lib/types";

const FREE_ITEMS = [
  "Free forever — no credit card required",
  "100 MB of private vault storage (files up to 25 MB)",
  "3D oak bookcase & interactive page preview dialog",
  "Slides, Scroll & PDF Page View modes",
  "Silk Ribbon bookmark & auto-resume",
  "Full-book search, Contents, Dictionary & Read Aloud",
  "Daily page goals & streak tracking",
];

const PREMIUM_ITEMS = [
  "5 GB of private vault storage (files up to 50 MB)",
  "Everything in Just Read mode unlocked at scale",
  "Google & Email multi-device vault sync",
  "18-ink highlights, margin notes & sticky bands (Study Desk · Soon)",
  "SM-2 flashcards & daily revision queue (Study Desk · Soon)",
  "Anki, Notion, Obsidian & Kindle tools (Study Desk · Soon)",
];

export function Pricing() {
  const router = useRouter();
  const { user } = useAuthSession();
  const [pendingPlan, setPendingPlan] = useState<BillingPlanId | null>(null);

  function handleSelectPaidPlan(plan: BillingPlanId) {
    if (!user) {
      setPendingPlan(plan);
      return;
    }
    router.push(`/dashboard?section=billing&plan=${plan}`);
  }

  const returnAfterAuth = pendingPlan
    ? `/dashboard?section=billing&plan=${pendingPlan}`
    : "/dashboard?section=billing";

  return (
    <section id="pricing" className="py-8 sm:py-10">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
          Pricing
        </p>
        <h2 className="mt-2 font-serif text-[clamp(1.5rem,1.1rem+1.5vw,2.15rem)] font-semibold tracking-tight text-[var(--text)]">
          Fair prices, built for readers
        </h2>
        <p className="mt-1.5 text-[15px] text-[var(--muted)]">
          Start free forever at ₹0 ($0). Upgrade to ₹99 ($1.29)/month or save with ₹499 ($5.99)
          for 6 months.
        </p>

        <div className="mt-5 sm:mt-6 grid gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: Free Forever (₹0 / $0) */}
          <div className="scroll-reveal hover-lift shadow-classic-card flex flex-col justify-between rounded-[18px] sm:rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-7">
            <div>
              <p className="font-serif text-[18px] sm:text-[20px] font-semibold text-[var(--text)]">Free</p>
              <p className="mt-1.5 sm:mt-2 font-serif text-[26px] sm:text-[34px] font-bold text-[var(--text)]">
                ₹0{" "}
                <span className="text-[14px] sm:text-[16px] font-normal text-[var(--muted)]">($0) / forever</span>
              </p>
              <p className="mt-1 text-[12px] sm:text-[13px] text-[var(--muted)]">
                No credit card required to start
              </p>

              <ul className="mt-4 sm:mt-6 space-y-2 text-[13px] sm:text-[15px] text-[var(--muted)]">
                {FREE_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-emerald)]" strokeWidth={2.25} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/dashboard"
              className="mt-6 sm:mt-8 inline-flex min-h-[42px] sm:min-h-[44px] w-full items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-5 text-[13px] sm:text-[14px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Start Reading Free
            </Link>
          </div>

          {/* Card 2: Monthly (₹99 / $1.29 per month) */}
          <div className="scroll-reveal hover-lift card-stagger-1 shadow-classic-card flex flex-col justify-between rounded-[18px] sm:rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-7">
            <div>
              <p className="font-serif text-[18px] sm:text-[20px] font-semibold text-[var(--text)]">Monthly</p>
              <p className="mt-1.5 sm:mt-2 font-serif text-[26px] sm:text-[34px] font-bold text-[var(--text)]">
                ₹99{" "}
                <span className="text-[14px] sm:text-[16px] font-normal text-[var(--muted)]">
                  ($1.29) / month
                </span>
              </p>
              <p className="mt-1 text-[12px] sm:text-[13px] text-[var(--muted)]">
                Flexible month-to-month access
              </p>

              <ul className="mt-4 sm:mt-6 space-y-2 text-[13px] sm:text-[15px] text-[var(--muted)]">
                {PREMIUM_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-emerald)]" strokeWidth={2.25} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPaidPlan("monthly")}
              className="mt-6 sm:mt-8 inline-flex min-h-[42px] sm:min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] border border-[var(--accent)] bg-[var(--surface-2)] px-5 text-[13px] sm:text-[14px] font-semibold text-[var(--text)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
            >
              Choose Monthly
            </button>
          </div>

          {/* Card 3: 6 Months (₹499 / $5.99 for 6 months) */}
          <div className="scroll-reveal hover-lift card-stagger-2 shadow-classic-hero md:col-span-2 lg:col-span-1 flex flex-col justify-between rounded-[18px] sm:rounded-[20px] border border-[#D4A359]/50 bg-[var(--featured-bg)] p-4 sm:p-7 text-[#F2EFE9]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-serif text-[18px] sm:text-[20px] font-semibold text-[#D4A359]">6 Months</p>
                <span className="rounded-full border border-[#D4A359]/45 bg-[#D4A359]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#D4A359]">
                  Save ₹95 ($1.75)
                </span>
              </div>
              <p className="mt-1.5 sm:mt-2 font-serif text-[26px] sm:text-[34px] font-bold text-[#F2EFE9]">
                ₹499{" "}
                <span className="text-[14px] sm:text-[16px] font-normal text-[#A4B0A8]">
                  ($5.99) / 6 months
                </span>
              </p>
              <p className="mt-1 text-[12px] sm:text-[13px] text-[#A4B0A8]">
                Just ₹83 ($1.00)/month · One payment for 6 months
              </p>

              <ul className="mt-4 sm:mt-6 space-y-2 text-[13px] sm:text-[15px] text-[#F2EFE9]">
                {PREMIUM_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4A359]" strokeWidth={2.25} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPaidPlan("six_month")}
              className="mt-6 sm:mt-8 inline-flex min-h-[42px] sm:min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#D4A359] px-5 text-[13px] sm:text-[14px] font-semibold text-[#101512] hover:bg-[#E0B572]"
            >
              Get 6-Month Pass
            </button>
          </div>
        </div>

        <p className="mt-5 text-center text-[13px] text-[var(--muted)]">
          Pay cleanly with UPI or card. Personal 1-account license · Switch or cancel anytime.
        </p>
      </div>

      <AuthDialog
        open={pendingPlan !== null}
        initialMode="login"
        contextNotice="Sign in to your personal account first before paying. Paid plans are locked to one active user."
        oauthReturnUrl={returnAfterAuth}
        onClose={() => setPendingPlan(null)}
        onSuccess={() => {
          const target = returnAfterAuth;
          setPendingPlan(null);
          router.push(target);
        }}
      />
    </section>
  );
}
