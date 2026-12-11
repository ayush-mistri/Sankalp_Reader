"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { SankalpLogo } from "@/components/SankalpLogo";
import { apiFetch, setAuthSession } from "@/lib/api";
import { useOAuthError } from "@/lib/useOAuthError";
import type { AuthResponse } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useOAuthError("/login", setError);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const data = await apiFetch<AuthResponse>(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        },
        false
      );
      setAuthSession(data.accessToken, data.user);
      router.replace("/library");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-12">
      <div className="mb-6">
        <Link href="/">
          <SankalpLogo size={32} />
        </Link>
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-[#e7dfd1] bg-[#fffdf9] p-6 sm:p-7 shadow-[0_8px_30px_rgb(31,26,23,0.04)]">
        <h1 className="font-serif text-2xl font-semibold text-[#1f1a17]">
          Welcome back
        </h1>
        <p className="mt-1 text-sm text-[#6b6258]">
          Sign in to continue reading and reviewing your notes.
        </p>

        <div className="mt-5">
          <GoogleSignInButton
            variant="classic"
            returnUrl="/library"
            errorPath="/login"
            onError={setError}
          />
          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#e7dfd1]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7f70]">
              or with email
            </span>
            <div className="h-px flex-1 bg-[#e7dfd1]" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-[#5c534a]">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-[#d8cdbc] bg-[#faf6ee]/50 px-3.5 py-2.5 text-sm text-[#1f1a17] focus:border-[#b45309] focus:bg-white focus:outline-none"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-[#5c534a]">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-[#d8cdbc] bg-[#faf6ee]/50 px-3.5 py-2.5 text-sm text-[#1f1a17] focus:border-[#b45309] focus:bg-white focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#b45309] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#92400e] disabled:opacity-50 transition-colors"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#6b6258]">
          New to Sankalp?{" "}
          <Link href="/register" className="font-semibold text-[#b45309] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
