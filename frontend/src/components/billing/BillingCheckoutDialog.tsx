"use client";

import { CheckCircle2, Lock, ShieldCheck, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { ApiError, apiFetch, updateAuthUser } from "@/lib/api";
import { BILLING_PLANS, getPlanDisplayPrice } from "@/lib/billingPlans";
import { useScrollLock } from "@/lib/useScrollLock";
import type {
  BillingPlanId,
  CheckoutIntentResponse,
  UserProfile,
  VerifyRazorpayPaymentResponse,
} from "@/lib/types";

interface RazorpaySuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
}

interface RazorpayConstructor {
  new (options: {
    key: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
    image?: string;
    order_id: string;
    prefill?: { name?: string; email?: string };
    theme?: { color?: string };
    handler: (response: RazorpaySuccessPayload) => void;
    modal?: { ondismiss?: () => void };
  }): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(Boolean(window.Razorpay));
      script.onerror = () => {
        razorpayScriptPromise = null;
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

interface BillingCheckoutDialogProps {
  open: boolean;
  planId: BillingPlanId | null;
  couponCode: string;
  discountApplied: boolean;
  user: UserProfile | null;
  returnPathAfterReauth: string;
  onClose: () => void;
  onRequireLogin: () => void;
}

export function BillingCheckoutDialog({
  open,
  planId,
  couponCode,
  discountApplied,
  user,
  returnPathAfterReauth,
  onClose,
  onRequireLogin,
}: BillingCheckoutDialogProps) {
  useScrollLock(open);
  if (!open || !planId || !user) return null;

  return (
    <BillingCheckoutDialogInner
      key={`${planId}-${user.id}-${discountApplied ? "disc" : "full"}`}
      planId={planId}
      couponCode={couponCode}
      discountApplied={discountApplied}
      user={user}
      returnPathAfterReauth={returnPathAfterReauth}
      onClose={onClose}
      onRequireLogin={onRequireLogin}
    />
  );
}

function BillingCheckoutDialogInner({
  planId,
  couponCode,
  discountApplied,
  user,
  returnPathAfterReauth,
  onClose,
  onRequireLogin,
}: {
  planId: BillingPlanId;
  couponCode: string;
  discountApplied: boolean;
  user: UserProfile;
  returnPathAfterReauth: string;
  onClose: () => void;
  onRequireLogin: () => void;
}) {
  const plan = BILLING_PLANS[planId];
  const { inr, usd } = getPlanDisplayPrice(planId, discountApplied);

  const [confirmPersonalUse, setConfirmPersonalUse] = useState(false);
  const [needsReauth, setNeedsReauth] = useState<{
    hasPassword: boolean;
    hasGoogle: boolean;
  } | null>(null);
  const [verificationPassword, setVerificationPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<CheckoutIntentResponse | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<VerifyRazorpayPaymentResponse | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function openRazorpayCheckout(order: CheckoutIntentResponse) {
    if (!order.razorpayKeyId || !order.razorpayOrderId) {
      setError("Razorpay order details are missing. Please try again.");
      return;
    }

    setError(null);
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setError("Could not load Razorpay Checkout. Check your internet connection and try again.");
      return;
    }

    const rzp = new window.Razorpay({
      key: order.razorpayKeyId,
      amount: order.amountPaise ?? order.amountInr * 100,
      currency: order.currency || "INR",
      name: "Sankalp Reader",
      description: `${plan.title} Membership`,
      ...(window.location.protocol === "https:"
        ? { image: `${window.location.origin}/images/sankalp-reader-logo.png` }
        : {}),
      order_id: order.razorpayOrderId,
      prefill: {
        name: order.boundName || user.fullName,
        email: order.boundEmail || user.email,
      },
      theme: { color: "#14804A" },
      handler: async (rzpResponse) => {
        setVerifyingPayment(true);
        setError(null);
        try {
          const verified = await apiFetch<VerifyRazorpayPaymentResponse>(
            "/api/billing/razorpay/verify",
            {
              method: "POST",
              body: JSON.stringify({
                orderId: order.orderId,
                razorpayOrderId: rzpResponse.razorpay_order_id,
                razorpayPaymentId: rzpResponse.razorpay_payment_id,
                razorpaySignature: rzpResponse.razorpay_signature,
              }),
            }
          );
          try {
            const freshProfile = await apiFetch<UserProfile>("/api/auth/me");
            updateAuthUser(freshProfile);
          } catch {
            updateAuthUser({
              plan: verified.plan || "Premium",
              maxStorageBytes: 5 * 1024 * 1024 * 1024,
              maxFileSizeBytes: 0,
              isTrialActive: false,
              trialExpired: false,
            });
          }
          setVerifiedResult(verified);
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : "Payment succeeded, but verification failed. Please contact support with your payment ID."
          );
        } finally {
          setVerifyingPayment(false);
        }
      },
      modal: {
        ondismiss: () => {
          setError("Payment cancelled. Click Pay with Razorpay whenever you're ready.");
        },
      },
    });
    rzp.open();
  }

  async function handleSubmitCheckout(e: FormEvent) {
    e.preventDefault();
    if (!confirmPersonalUse) {
      setError(`Please confirm this plan is solely for ${user.email}.`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await apiFetch<CheckoutIntentResponse>("/api/billing/checkout-intent", {
        method: "POST",
        body: JSON.stringify({
          plan: planId,
          couponCode: discountApplied ? couponCode.trim() : null,
          confirmPersonalUse,
          verificationPassword: verificationPassword || null,
        }),
      });
      setOrderResult(result);
      setNeedsReauth(null);
      if (result.gatewayConfigured && result.razorpayOrderId && result.razorpayKeyId) {
        await openRazorpayCheckout(result);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "SESSION_CONFLICT" || err.status === 401 && err.code !== "REAUTH_REQUIRED") {
          onClose();
          onRequireLogin();
          return;
        }
        if (err.code === "REAUTH_REQUIRED") {
          setNeedsReauth({
            hasPassword: Boolean(err.payload?.hasPassword ?? user.hasPassword),
            hasGoogle: Boolean(
              err.payload?.hasGoogle ?? user.linkedProviders?.includes("google")
            ),
          });
          setError(err.message);
          return;
        }
      }
      setError(err instanceof Error ? err.message : "Could not verify checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleGoogleReverify() {
    const url = new URL("/api/auth/oauth/google", window.location.origin);
    url.searchParams.set("returnUrl", returnPathAfterReauth);
    url.searchParams.set("errorPath", returnPathAfterReauth.split("?")[0] || "/dashboard");
    window.location.assign(url.toString());
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Verify account before paying for ${plan.title}`}
      onClick={onClose}
      className="backdrop-enter fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/60 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="dialog-enter shadow-classic-hero flex w-full max-w-md max-h-[92dvh] cursor-default flex-col overflow-y-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 text-[var(--text)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              Account Ownership Check
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold text-[var(--text)]">
              {plan.title} · ${usd} (₹{inr})
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout dialog"
            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {verifiedResult ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-[14px] border border-[var(--accent)]/40 bg-[var(--surface-2)] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <p className="text-sm font-semibold text-[var(--text)]">
                  Payment confirmed &amp; Membership active
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted)]">{verifiedResult.message}</p>
              <div className="space-y-1 border-t border-[var(--border)] pt-2.5 text-xs">
                <p className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">Active plan</span>
                  <span className="font-semibold text-[var(--accent)]">{verifiedResult.plan}</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">Razorpay payment ID</span>
                  <span className="font-mono text-[11px] text-[var(--text)]">
                    {verifiedResult.paymentId}
                  </span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">Order ref</span>
                  <span className="font-mono text-[11px] text-[var(--muted)]">
                    {verifiedResult.orderId.slice(0, 12)}…
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              Done
            </button>
          </div>
        ) : orderResult ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-[14px] border border-[var(--accent)]/40 bg-[var(--surface-2)] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <p className="text-sm font-semibold text-[var(--text)]">
                  Account verified &amp; order locked
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted)]">{orderResult.message}</p>
              <div className="space-y-1 border-t border-[var(--border)] pt-2.5 text-xs">
                <p className="flex flex-wrap justify-between gap-2">
                  <span className="text-[var(--muted)]">Account owner</span>
                  <span className="min-w-0 break-all font-semibold text-[var(--text)]">{orderResult.boundEmail}</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">Total due</span>
                  <span className="font-semibold text-[var(--text)]">
                    ₹{orderResult.amountInr} (${orderResult.amountUsd})
                  </span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">Single-device lock</span>
                  <span className="font-semibold text-[var(--accent)]">Enabled (1 session)</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">Order ref</span>
                  <span className="font-mono text-[11px] text-[var(--muted)]">
                    {orderResult.orderId.slice(0, 12)}…
                  </span>
                </p>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs text-[var(--danger-text)]"
              >
                {error}
              </p>
            )}

            {orderResult.gatewayConfigured && orderResult.razorpayOrderId && orderResult.razorpayKeyId ? (
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => void openRazorpayCheckout(orderResult)}
                className="min-h-[44px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {verifyingPayment
                  ? "Verifying Razorpay payment..."
                  : `Pay ₹${orderResult.amountInr} with Razorpay`}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                Done
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmitCheckout} className="mt-5 space-y-4">
            {/* Signed-in account card */}
            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={user.fullName}
                  email={user.email}
                  avatarUrl={user.avatarUrl}
                  size={38}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">
                    {user.fullName}
                  </p>
                  <p className="truncate text-xs text-[var(--muted)]">{user.email}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                  <ShieldCheck className="h-3 w-3" />
                  Verified
                </span>
              </div>

              <div className="flex items-start gap-2 border-t border-[var(--border)] pt-2.5 text-[11px] leading-relaxed text-[var(--muted)]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>
                  <strong>Personal license lock:</strong> This payment binds to{" "}
                  <strong className="text-[var(--text)]">{user.email}</strong> on{" "}
                  <strong className="text-[var(--text)]">
                    {user.currentDevice || "this browser"}
                  </strong>
                  . Only one active device is permitted; signing in elsewhere signs out prior
                  sessions.
                </span>
              </div>
            </div>

            {needsReauth && (
              <div className="rounded-[12px] border border-[var(--accent)]/45 bg-[var(--surface-2)] p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--text)]">
                  Confirm it&apos;s you before paying
                </p>
                {needsReauth.hasPassword && (
                  <input
                    type="password"
                    required={!needsReauth.hasGoogle}
                    value={verificationPassword}
                    onChange={(e) => setVerificationPassword(e.target.value)}
                    placeholder="Enter your account password"
                    className="block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-none"
                  />
                )}
                {needsReauth.hasGoogle && (
                  <button
                    type="button"
                    onClick={handleGoogleReverify}
                    className="min-h-[38px] w-full cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    Re-verify identity with Google
                  </button>
                )}
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 text-xs leading-relaxed text-[var(--muted)]">
              <input
                type="checkbox"
                checked={confirmPersonalUse}
                onChange={(e) => setConfirmPersonalUse(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"
              />
              <span>
                I confirm I am <strong className="text-[var(--text)]">{user.email}</strong> and
                this subscription is for my own personal use only (not shared with others).
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs text-[var(--danger-text)]"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full cursor-pointer rounded-[10px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {submitting
                ? "Verifying account & creating order..."
                : `Verify & Continue to Pay ₹${inr} ($${usd})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
