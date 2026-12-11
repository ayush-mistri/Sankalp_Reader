"use client";

import { Check, Gift, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { BillingCheckoutDialog } from "@/components/billing/BillingCheckoutDialog";
import { getPlanDisplayPrice } from "@/lib/billingPlans";
import { useAuthSession } from "@/lib/useAuthSession";
import type { BillingPlanId } from "@/lib/types";

interface BillingContentInlineProps {
  initialPlan?: BillingPlanId | null;
  onClearInitialPlan?: () => void;
  onOpenAuth?: (mode: "login" | "register", notice?: string) => void;
}

export function BillingContentInline({
  initialPlan = null,
  onClearInitialPlan,
  onOpenAuth,
}: BillingContentInlineProps) {
  const { user, sessionNotice } = useAuthSession();
  const [coupon, setCoupon] = useState("");
  const [discountApplied, setDiscountApplied] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<BillingPlanId | null>(null);
  const [inlineAuthPlan, setInlineAuthPlan] = useState<BillingPlanId | null>(null);

  const { inr: monthlyInr, usd: monthlyUsd } = getPlanDisplayPrice("monthly", discountApplied);
  const { inr: sixMonthInr, usd: sixMonthUsd } = getPlanDisplayPrice("six_month", discountApplied);

  const activeCheckoutPlan = selectedPlan ?? (user ? initialPlan : null);

  function handleStartPayment(plan: BillingPlanId) {
    if (!user) {
      if (onOpenAuth) {
        onOpenAuth(
          "login",
          "Please sign in first before continuing to payment. Paid plans enforce 1 active account session."
        );
      } else {
        setInlineAuthPlan(plan);
      }
      return;
    }
    setSelectedPlan(plan);
  }

  return (
    <main className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Subscription
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Billing &amp; Plan
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Try at $0 (₹0) for 7 days, then choose $2.49 (₹199)/month or $11.99 (₹999) for 6
            months.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            placeholder="Student code (STUDENT20)"
            aria-label="Student discount code"
            className="min-h-[40px] w-48 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setDiscountApplied(coupon.trim().toUpperCase() === "STUDENT20")}
            className="shadow-classic-card min-h-[40px] cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            {discountApplied ? "20% Off Applied" : "Apply Code"}
          </button>
        </div>
      </div>

      {/* Ownership & Single-Person Security Notice */}
      <div className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2.5 text-[var(--muted)]">
          {user ? (
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          ) : (
            <Lock className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          )}
          <span>
            {user ? (
              <>
                Verified account holder:{" "}
                <strong className="text-[var(--text)]">{user.email}</strong> · Protected by
                single-device active session lock.
              </>
            ) : (
              <>
                Sign in required before payment · Paid accounts are strictly locked to{" "}
                <strong className="text-[var(--text)]">one user &amp; one active session</strong>.
              </>
            )}
          </span>
        </div>

        {!user && (
          <button
            type="button"
            onClick={() =>
              onOpenAuth
                ? onOpenAuth("login", "Sign in first to unlock Billing & Plan checkout.")
                : setInlineAuthPlan("monthly")
            }
            className="inline-flex min-h-[34px] cursor-pointer items-center rounded-[9px] bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            Sign in first
          </button>
        )}
      </div>

      {sessionNotice && (
        <p
          role="alert"
          className="rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-xs text-[var(--danger-text)]"
        >
          {sessionNotice}
        </p>
      )}

      {/* Three Plan Cards: Free Trial, Monthly, 6 Months */}
      <div className="grid gap-6 xl:grid-cols-3 items-stretch">
        {/* Card 1: Free Trial */}
        <div className="shadow-classic-card hover-lift flex flex-col justify-between rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7">
          <div>
            <span className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Current Plan
            </span>
            <h2 className="mt-3 font-serif text-2xl font-semibold text-[var(--text)]">
              Free Trial (7 Days)
            </h2>
            <p className="mt-2 font-serif text-3xl font-bold text-[var(--text)]">
              $0 <span className="text-sm font-normal text-[var(--muted)]">(₹0) / 7 days</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-[var(--muted)]">
              {[
                "7-day free access to the reading & revision desk",
                "100 MB private cloud storage (files up to 25 MB)",
                "Up to 3 active SM-2 flashcard decks",
                "PDF, EPUB, TXT study reader & 4 ink highlights",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--muted)]">
            7-day free trial active · 42 MB of 100 MB used
          </div>
        </div>

        {/* Card 2: Monthly */}
        <div className="shadow-classic-card hover-lift flex flex-col justify-between rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7">
          <div>
            <span className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text)]">
              Flexible Monthly
            </span>
            <h2 className="mt-3 font-serif text-2xl font-semibold text-[var(--text)]">Monthly</h2>
            <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-[var(--text)]">
              ${monthlyUsd}{" "}
              <span className="text-sm font-normal text-[var(--muted)]">
                (₹{monthlyInr}) / month
              </span>
            </p>
            {discountApplied && (
              <p className="mt-1 text-xs font-semibold text-[var(--accent)]">
                20% student discount applied (STUDENT20)
              </p>
            )}
            <ul className="mt-5 space-y-2.5 text-sm text-[var(--muted)]">
              {[
                "5 GB private book storage (files up to 50 MB)",
                "Unlimited flashcard decks & daily revision email",
                "Kindle & Readwise import + offline reading mode",
                "Personal single-user license · Pay via UPI or card",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => handleStartPayment("monthly")}
            className="mt-6 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] border border-[var(--accent)] bg-[var(--surface-2)] px-6 text-sm font-semibold text-[var(--text)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
          >
            {user ? `Choose Monthly · $${monthlyUsd} (₹${monthlyInr})` : "Sign in to Pay Monthly"}
          </button>
        </div>

        {/* Card 3: 6 Months Pass */}
        <div
          className="shadow-classic-hero hover-lift flex flex-col justify-between rounded-[20px] border border-[#D4A359]/45 p-6 sm:p-7 text-[#F2EFE9]"
          style={{
            background:
              "linear-gradient(135deg, var(--featured-grad-from) 0%, var(--featured-grad-to) 100%)",
          }}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-full border border-[#D4A359]/40 bg-[#101512]/50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#D4A359]">
                Best Value
              </span>
              <span className="rounded-full bg-[#D4A359]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#D4A359]">
                Save $2.95 (₹195)
              </span>
            </div>
            <h2 className="mt-3 font-serif text-2xl font-semibold text-[#F2EFE9]">6 Months</h2>
            <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-[#F2EFE9]">
              ${sixMonthUsd}{" "}
              <span className="text-sm font-normal text-[#A4B0A8]">
                (₹{sixMonthInr}) / 6 months
              </span>
            </p>
            <p className="mt-1 text-xs font-medium text-[#D4A359]">
              Just ${(Number(sixMonthUsd) / 6).toFixed(2)} (₹{Math.round(sixMonthInr / 6)})/month ·
              Single 6-month pass
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-[#DCE4DF]">
              {[
                "5 GB private book storage (files up to 50 MB)",
                "Unlimited flashcard decks & daily revision email",
                "Kindle & Readwise import + Anki, Notion & PDF export",
                "Verified single-owner account · Pay via UPI or card",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4A359]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => handleStartPayment("six_month")}
            className="mt-6 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#D4A359] px-6 text-sm font-semibold text-[#101512] hover:bg-[#E0B572]"
          >
            {user ? `Get 6 Months · $${sixMonthUsd} (₹${sixMonthInr})` : "Sign in for 6-Month Pass"}
          </button>
        </div>
      </div>

      {/* Referral Rewards */}
      <section className="shadow-classic-card flex flex-col gap-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
            <Gift className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              Referral Rewards
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Invite a fellow reader and both of you receive +50 MB additional private storage.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText("https://sankalpreader.in/?ref=study");
            setCopiedRef(true);
          }}
          className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
        >
          {copiedRef ? "Referral Link Copied" : "Copy Referral Link"}
        </button>
      </section>

      <BillingCheckoutDialog
        open={activeCheckoutPlan !== null && Boolean(user)}
        planId={activeCheckoutPlan}
        couponCode={coupon}
        discountApplied={discountApplied}
        user={user}
        returnPathAfterReauth={`/dashboard?section=billing&plan=${activeCheckoutPlan ?? "monthly"}`}
        onClose={() => {
          setSelectedPlan(null);
          onClearInitialPlan?.();
        }}
        onRequireLogin={() => {
          onOpenAuth?.(
            "login",
            "Session verification expired or signed in on another device. Please sign in again."
          );
        }}
      />

      <AuthDialog
        open={inlineAuthPlan !== null}
        initialMode="login"
        contextNotice="Sign in first to pay. Paid subscriptions are locked to your own single-user account."
        oauthReturnUrl={`/dashboard?section=billing&plan=${inlineAuthPlan ?? "monthly"}`}
        onClose={() => setInlineAuthPlan(null)}
        onSuccess={() => {
          if (inlineAuthPlan) {
            setSelectedPlan(inlineAuthPlan);
          }
          setInlineAuthPlan(null);
        }}
      />
    </main>
  );
}
