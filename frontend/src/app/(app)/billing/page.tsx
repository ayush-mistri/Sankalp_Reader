"use client";

import Link from "next/link";
import { ArrowLeft, Check, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { BillingCheckoutDialog } from "@/components/billing/BillingCheckoutDialog";
import { getPlanDisplayPrice } from "@/lib/billingPlans";
import { useAuthSession } from "@/lib/useAuthSession";
import type { BillingPlanId } from "@/lib/types";

export default function BillingPage() {
  const { user, sessionNotice } = useAuthSession();
  const [coupon, setCoupon] = useState("");
  const [discountApplied, setDiscountApplied] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<BillingPlanId | null>(null);
  const [authPromptPlan, setAuthPromptPlan] = useState<BillingPlanId | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const planParam = params.get("plan");
    if (planParam !== "monthly" && planParam !== "six_month") return;

    const timer = window.setTimeout(() => {
      setSelectedPlan(planParam);
      params.delete("plan");
      const rest = params.toString();
      window.history.replaceState({}, "", rest ? `/billing?${rest}` : "/billing");
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const { inr: monthlyInr, usd: monthlyUsd } = getPlanDisplayPrice("monthly", discountApplied);
  const { inr: sixMonthInr, usd: sixMonthUsd } = getPlanDisplayPrice("six_month", discountApplied);

  function handleStartPayment(plan: BillingPlanId) {
    if (!user) {
      setAuthPromptPlan(plan);
      return;
    }
    setSelectedPlan(plan);
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F3D2A]">
      <header className="sticky top-0 z-40 h-16 border-b border-[#D3E8DA] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-7 lg:px-10">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            Back
          </Link>
          <span className="truncate font-serif text-base sm:text-lg font-semibold">Plans &amp; Billing</span>
          <div className="hidden sm:block sm:w-16" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-semibold">Plans &amp; Pricing</h1>
            <p className="text-xs text-[#3F6B55]">
              Free forever at ₹0 ($0) for 100 MB, or upgrade to ₹99 ($1.29)/month or ₹499 ($5.99)
              for 6 months.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={coupon}
              onChange={(e) => setCoupon(e.target.value)}
              placeholder="Student code (STUDENT20)"
              className="rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-xs text-[#0F3D2A] placeholder:text-[#3F6B55] focus:border-[#14804A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setDiscountApplied(coupon.trim().toUpperCase() === "STUDENT20")}
              className="cursor-pointer rounded-[10px] border border-[#D3E8DA] bg-[#F3FAF5] px-3 py-2 text-xs font-semibold text-[#0F3D2A] hover:border-[#14804A]"
            >
              {discountApplied ? "20% Off Applied" : "Apply"}
            </button>
          </div>
        </div>

        {/* Account Lock Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#D3E8DA] bg-[#F3FAF5] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-[#3F6B55]">
            {user ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#14804A]" />
            ) : (
              <Lock className="h-4 w-4 shrink-0 text-[#14804A]" />
            )}
            <span>
              {user ? (
                <>
                  Signed in as <strong className="text-[#0F3D2A]">{user.email}</strong> · Personal
                  1-device session lock active.
                </>
              ) : (
                <>Sign in required before payment · Accounts are restricted to one user at a time.</>
              )}
            </span>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => setAuthPromptPlan("monthly")}
              className="inline-flex min-h-[34px] cursor-pointer items-center rounded-[9px] bg-[#14804A] px-3.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]"
            >
              Sign in first
            </button>
          )}
        </div>

        {sessionNotice && (
          <p role="alert" className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {sessionNotice}
          </p>
        )}

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: Free Forever */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[#D3E8DA] bg-[#F3FAF5] p-6">
            <div>
              <p className="font-serif text-xl font-semibold">Free Forever</p>
              <p className="mt-2 font-serif text-3xl font-bold">
                ₹0 <span className="text-sm font-normal text-[#3F6B55]">($0) / forever</span>
              </p>
              <ul className="mt-5 space-y-2 text-sm text-[#3F6B55]">
                {[
                  "Free forever — no credit card required",
                  "100 MB private cloud storage (files up to 25 MB)",
                  "3D oak bookcase, Silk Ribbon & reading modes",
                  "Search, Dictionary, Read Aloud & Goals",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#14804A]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <Link
              href="/dashboard"
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-[#D3E8DA] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#0F3D2A] hover:border-[#14804A]"
            >
              Open Reading Desk
            </Link>
          </div>

          {/* Card 2: Monthly */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[#D3E8DA] bg-[#FFFFFF] p-6">
            <div>
              <p className="font-serif text-xl font-semibold">Monthly</p>
              <p className="mt-2 font-serif text-3xl font-bold tabular-nums">
                ₹{monthlyInr}{" "}
                <span className="text-sm font-normal text-[#3F6B55]">
                  (${monthlyUsd}) / month
                </span>
              </p>
              <ul className="mt-5 space-y-2 text-sm text-[#3F6B55]">
                {[
                  "5 GB private book storage (files up to 50 MB)",
                  "Google & Email multi-device vault sync",
                  "18-ink notes & flashcards (Study Desk · Soon)",
                  "Personal 1-user license · UPI or card",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#14804A]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleStartPayment("monthly")}
              className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] bg-[#14804A] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0F6B40]"
            >
              {user ? `Choose Monthly · ₹${monthlyInr} ($${monthlyUsd})` : "Sign in to Pay Monthly"}
            </button>
          </div>

          {/* Card 3: 6 Months */}
          <div
            className="md:col-span-2 lg:col-span-1 flex flex-col justify-between rounded-[22px] p-6 text-[#FFFFFF] shadow-[0_14px_32px_rgba(11,74,46,0.22)]"
            style={{ background: "linear-gradient(135deg, #0B4A2E 0%, #14804A 100%)" }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-serif text-xl font-semibold">6 Months</p>
                <span className="rounded-full bg-[#FFFFFF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#B4EFD0]">
                  Save ₹95 ($1.75)
                </span>
              </div>
              <p className="mt-2 font-serif text-3xl font-bold tabular-nums">
                ₹{sixMonthInr}{" "}
                <span className="text-sm font-normal text-[#CFEBDA]">
                  (${sixMonthUsd}) / 6 months
                </span>
              </p>
              <ul className="mt-5 space-y-2 text-sm">
                {[
                  "5 GB private book storage (files up to 50 MB)",
                  "Google & Email multi-device vault sync",
                  "Anki, Obsidian, Notion & Kindle (Study Desk · Soon)",
                  "Verified single-owner checkout",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#B4EFD0]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleStartPayment("six_month")}
              className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#0F3D2A] hover:bg-[#F3FAF5]"
            >
              {user ? `Get 6 Months · ₹${sixMonthInr} ($${sixMonthUsd})` : "Sign in for 6-Month Pass"}
            </button>
          </div>
        </div>

        {/* Referral Rewards */}
        <section className="rounded-[20px] border border-[#D3E8DA] bg-[#F3FAF5] p-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold">Referral Rewards</h2>
            <p className="text-xs text-[#3F6B55]">
              Invite a friend and both of you get +50 MB extra private storage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText("https://sankalpreader.in/?ref=study");
              setCopiedRef(true);
            }}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center rounded-[10px] bg-[#14804A] px-4 text-xs font-semibold text-[#FFFFFF]"
          >
            {copiedRef ? "Copied!" : "Copy Referral Link"}
          </button>
        </section>
      </main>

      <BillingCheckoutDialog
        open={selectedPlan !== null && Boolean(user)}
        planId={selectedPlan}
        couponCode={coupon}
        discountApplied={discountApplied}
        user={user}
        returnPathAfterReauth={`/billing?plan=${selectedPlan ?? "monthly"}`}
        onClose={() => setSelectedPlan(null)}
        onRequireLogin={() => setAuthPromptPlan(selectedPlan ?? "monthly")}
      />

      <AuthDialog
        open={authPromptPlan !== null}
        initialMode="login"
        contextNotice="Sign in first before paying. Paid accounts allow only one active session at a time."
        oauthReturnUrl={`/billing?plan=${authPromptPlan ?? "monthly"}`}
        onClose={() => setAuthPromptPlan(null)}
        onSuccess={() => {
          if (authPromptPlan) {
            setSelectedPlan(authPromptPlan);
          }
          setAuthPromptPlan(null);
        }}
      />
    </div>
  );
}
