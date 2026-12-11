"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState } from "react";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useAuthSession } from "@/lib/useAuthSession";
import type { BillingPlanId } from "@/lib/types";

const FREE_ITEMS = [
  "7-day free trial access",
  "100 MB of private storage",
  "Files up to 25 MB",
  "Highlights, notes, and bookmarks",
  "Search inside a book",
  "Markdown export",
  "3 flashcard decks",
];

const PREMIUM_ITEMS = [
  "5 GB of private storage",
  "Files up to 50 MB",
  "Unlimited flashcard decks",
  "Kindle & Readwise import",
  "Daily revision email",
  "Anki, Notion, Obsidian & PDF export",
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
    <section id="pricing" className="py-10">
      <div className="mx-auto w-[82%] max-w-[1600px] max-[860px]:w-full max-[860px]:px-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--eyebrow)]">
          Pricing
        </p>
        <h2 className="mt-2 font-serif text-[28px] sm:text-[34px] font-semibold tracking-tight text-[var(--text)]">
          Fair prices, built for readers
        </h2>
        <p className="mt-1.5 text-[15px] text-[var(--muted)]">
          Try the desk free for 7 days at $0 (₹0). Continue with $2.49 (₹199)/month or save with
          $11.99 (₹999) for 6 months.
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {/* Card 1: Free Trial ($0 / ₹0) */}
          <div className="scroll-reveal hover-lift shadow-classic-card flex flex-col justify-between rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-7">
            <div>
              <p className="font-serif text-[20px] font-semibold text-[var(--text)]">Free Trial</p>
              <p className="mt-2 font-serif text-[34px] font-bold text-[var(--text)]">
                $0{" "}
                <span className="text-[16px] font-normal text-[var(--muted)]">(₹0) / 7 days</span>
              </p>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                No credit card required to start
              </p>

              <ul className="mt-6 space-y-2.5 text-[15px] text-[var(--muted)]">
                {FREE_ITEMS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" strokeWidth={2.25} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/dashboard"
              className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-5 text-[14px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Start 7-day free trial
            </Link>
          </div>

          {/* Card 2: Monthly ($2.49 / ₹199 per month) */}
          <div className="scroll-reveal hover-lift shadow-classic-card flex flex-col justify-between rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-7">
            <div>
              <p className="font-serif text-[20px] font-semibold text-[var(--text)]">Monthly</p>
              <p className="mt-2 font-serif text-[34px] font-bold text-[var(--text)]">
                $2.49{" "}
                <span className="text-[16px] font-normal text-[var(--muted)]">
                  (₹199) / month
                </span>
              </p>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                Flexible month-to-month access
              </p>

              <ul className="mt-6 space-y-2.5 text-[15px] text-[var(--muted)]">
                {PREMIUM_ITEMS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" strokeWidth={2.25} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPaidPlan("monthly")}
              className="mt-8 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] border border-[var(--accent)] bg-[var(--surface-2)] px-5 text-[14px] font-semibold text-[var(--text)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
            >
              Choose Monthly
            </button>
          </div>

          {/* Card 3: 6 Months ($11.99 / ₹999 for 6 months) */}
          <div className="scroll-reveal hover-lift shadow-classic-hero flex flex-col justify-between rounded-[20px] border border-[#D4A359]/50 bg-[var(--featured-bg)] p-7 text-[#F2EFE9]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-serif text-[20px] font-semibold text-[#D4A359]">6 Months</p>
                <span className="rounded-full border border-[#D4A359]/45 bg-[#D4A359]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#D4A359]">
                  Save $2.95 (₹195)
                </span>
              </div>
              <p className="mt-2 font-serif text-[34px] font-bold text-[#F2EFE9]">
                $11.99{" "}
                <span className="text-[16px] font-normal text-[#A4B0A8]">
                  (₹999) / 6 months
                </span>
              </p>
              <p className="mt-1 text-[13px] text-[#A4B0A8]">
                Just $2.00 (₹167)/month · One payment for 6 months
              </p>

              <ul className="mt-6 space-y-2.5 text-[15px] text-[#F2EFE9]">
                {PREMIUM_ITEMS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 shrink-0 text-[#D4A359]" strokeWidth={2.25} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPaidPlan("six_month")}
              className="mt-8 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#D4A359] px-5 text-[14px] font-semibold text-[#101512] hover:bg-[#E0B572]"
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
