"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { apiFetch } from "@/lib/api";

const verificationRequests = new Map<string, Promise<{ message: string }>>();

function verifyEmailOnce(token: string): Promise<{ message: string }> {
  const existing = verificationRequests.get(token);
  if (existing) return existing;
  const req = apiFetch<{ message: string }>(
    `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
    { method: "GET" },
    false
  );
  verificationRequests.set(token, req);
  return req;
}

function VerifyEmailRedirectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  useEffect(() => {
    if (!token) {
      router.replace("/?auth=login&verifyError=Missing+verification+token.");
      return;
    }

    let active = true;
    verifyEmailOnce(token)
      .then(() => {
        if (active) {
          router.replace("/?auth=login&verified=1");
        }
      })
      .catch((err) => {
        if (active) {
          const msg = err instanceof Error ? err.message : "Verification failed.";
          router.replace(`/?auth=login&verifyError=${encodeURIComponent(msg)}`);
        }
      });

    return () => {
      active = false;
    };
  }, [router, token]);

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12 text-sm text-[var(--muted)]">
      Verifying your email...
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center px-4 py-12 text-sm text-[var(--muted)]">
          Verifying your email...
        </main>
      }
    >
      <VerifyEmailRedirectContent />
    </Suspense>
  );
}
