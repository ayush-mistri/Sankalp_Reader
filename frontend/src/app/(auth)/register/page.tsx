"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { SankalpLogo } from "@/components/SankalpLogo";
import { apiFetch } from "@/lib/api";
import { useOAuthError } from "@/lib/useOAuthError";

interface RegisterResponse {
  message: string;
  devVerificationPath?: string | null;
}

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RegisterResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useOAuthError("/register", setError);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setSubmitting(true);

    try {
      const data = await apiFetch<RegisterResponse>(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify({ fullName, email, password }),
        },
        false
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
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
          Begin your library
        </h1>
        <p className="mt-1 text-sm text-[#6b6258]">
          Free plan includes 100 MB private book storage.
        </p>

        {result ? (
          <div className="mt-6 space-y-3">
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
              {result.message}
            </p>

            {result.devVerificationPath && (
              <Link
                href={result.devVerificationPath}
                className="block w-full rounded-xl bg-[#b45309] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#92400e] transition-colors"
              >
                Verify Email Now (Dev Mode)
              </Link>
            )}

            <Link
              href="/login"
              className="block w-full rounded-xl border border-[#d8cdbc] bg-[#faf6ee] px-4 py-2.5 text-center text-sm font-semibold text-[#1f1a17] hover:bg-[#f2eadc] transition-colors"
            >
              Go to Sign in
            </Link>
          </div>
        ) : (
          <div className="mt-5">
            <GoogleSignInButton
              variant="classic"
              returnUrl="/library"
              errorPath="/register"
              label="Continue with Google"
              onError={setError}
            />
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#e7dfd1]" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8c7f70]">
                or with email
              </span>
              <div className="h-px flex-1 bg-[#e7dfd1]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="fullName" className="block text-xs font-semibold uppercase tracking-wider text-[#5c534a]">
                  Full name
                </label>
              <input
                id="fullName"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-[#d8cdbc] bg-[#faf6ee]/50 px-3.5 py-2.5 text-sm text-[#1f1a17] focus:border-[#b45309] focus:bg-white focus:outline-none"
                placeholder="Sankalp Sharma"
              />
            </div>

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
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-[#d8cdbc] bg-[#faf6ee]/50 px-3.5 py-2.5 text-sm text-[#1f1a17] focus:border-[#b45309] focus:bg-white focus:outline-none"
                placeholder="At least 8 characters"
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
                {submitting ? "Creating account..." : "Create account"}
              </button>
            </form>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-[#6b6258]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#b45309] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
