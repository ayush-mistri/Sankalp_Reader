import type { BillingPlanId } from "./types";

export interface BillingPlanDetails {
  id: BillingPlanId;
  title: string;
  periodLabel: string;
  baseInr: number;
  baseUsd: number;
}

export const BILLING_PLANS: Record<BillingPlanId, BillingPlanDetails> = {
  monthly: {
    id: "monthly",
    title: "Monthly Pass",
    periodLabel: "/ month",
    baseInr: 199,
    baseUsd: 2.49,
  },
  six_month: {
    id: "six_month",
    title: "6 Months Pass",
    periodLabel: "/ 6 months",
    baseInr: 999,
    baseUsd: 11.99,
  },
};

export function getPlanDisplayPrice(planId: BillingPlanId, discountApplied: boolean) {
  const plan = BILLING_PLANS[planId];
  const inr = discountApplied ? Math.round(plan.baseInr * 0.8) : plan.baseInr;
  const usd = discountApplied ? (plan.baseUsd * 0.8).toFixed(2) : plan.baseUsd.toFixed(2);
  return { inr, usd };
}
