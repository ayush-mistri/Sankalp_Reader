"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SankalpLogo } from "@/components/SankalpLogo";
import { apiFetch } from "@/lib/api";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"verifying" | "success" | "error">("verifying");
  const [message, setMessage] = useState("Verifying your email...");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing verification token.");
      return;
    }

    let active = true;
    apiFetch<{ message: string }>(
      `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
      { method: "GET" },
      false
    )
      .then((res) => {
        if (active) {
          setStatus("success");
          setMessage(res.message);
        }
      })
      .catch((err) => {
        if (active) {
          setStatus("error");
          setMessage(err instanceof Error ? err.message : "Verification failed.");
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="w-full max-w-sm rounded-2xl border border-[#e7dfd1] bg-[#fffdf9] p-6 sm:p-7 shadow-[0_8px_30px_rgb(31,26,23,0.04)]">
      <h1 className="font-serif text-2xl font-semibold text-[#1f1a17]">
        Email Verification
      </h1>
      <p
        className={`mt-4 rounded-xl border px-3.5 py-3 text-sm ${
          status === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : status === "error"
            ? "border-red-200 bg-red-50 text-red-800"
            : "border-[#e7dfd1] bg-[#faf6ee] text-[#5c534a]"
        }`}
      >
        {message}
      </p>

      {status !== "verifying" && (
        <Link
          href="/login"
          className="mt-6 block w-full rounded-xl bg-[#b45309] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#92400e] transition-colors"
        >
          Continue to Sign in
        </Link>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-12">
      <div className="mb-6">
        <Link href="/">
          <SankalpLogo size={32} />
        </Link>
      </div>
      <Suspense fallback={<div className="text-sm text-[#6b6258]">Loading...</div>}>
        <VerifyEmailContent />
      </Suspense>
    </main>
  );
}
