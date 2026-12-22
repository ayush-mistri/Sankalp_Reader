"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, Crown, Download, ShieldCheck, Trash2, User } from "lucide-react";
import { FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { StorageMeter } from "@/components/ui/StorageMeter";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, formatBytes, setAuthSession, updateAuthUser } from "@/lib/api";
import {
  getGuestUsedStorageBytes,
  getLibrarySnapshot,
  getServerLibrarySnapshot,
  subscribeLibrary,
} from "@/lib/localBookStore";
import { useAuthSession } from "@/lib/useAuthSession";
import { WorkspaceModeSettingsCard } from "@/components/dashboard/WorkspaceModeSettings";

export function SettingsContentInline({
  view = "settings",
  onOpenAuth,
  onOpenBilling,
}: {
  view?: "profile" | "settings";
  onOpenAuth?: (mode: "login" | "register") => void;
  onOpenBilling?: () => void;
}) {
  const router = useRouter();
  const { user, checked } = useAuthSession();
  const libSnap = useSyncExternalStore(
    subscribeLibrary,
    getLibrarySnapshot,
    getServerLibrarySnapshot
  );
  const guestUsedBytes = getGuestUsedStorageBytes(libSnap.books, libSnap.trash);
  const [editedName, setEditedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  const trialDaysLeft =
    nowMs !== null && user?.isTrialActive && user.trialEndsAtUtc
      ? Math.max(1, Math.ceil((new Date(user.trialEndsAtUtc).getTime() - nowMs) / 86400000))
      : null;
  const isPaidMember = Boolean(user && user.plan.trim().toLowerCase() !== "free");
  const formattedLastSignIn = user?.lastLoginAtUtc
    ? new Date(user.lastLoginAtUtc).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;
  const formattedTrialEnd = user?.trialEndsAtUtc
    ? new Date(user.trialEndsAtUtc).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  const loading = !checked;
  const fullName = editedName ?? user?.fullName ?? "";

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName }),
      });
      updateAuthUser({ fullName });
      setEditedName(null);
      setMessage("Profile updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleExportData() {
    setError(null);
    try {
      const res = await fetch("/api/account/export", { credentials: "include" });
      if (!res.ok) throw new Error("Sign in to export your synced account data.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "sankalp-reader-export.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    }
  }

  async function executeDeleteAccount() {
    try {
      await apiFetch("/api/account", { method: "DELETE" });
      setAuthSession(null, null);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete account.");
    }
  }

  if (view === "settings") {
    return (
      <main className="w-full space-y-6">
        <div className="border-b border-[var(--border)] pb-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Workspace Preferences
          </p>
          <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Settings &amp; Preferences
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Customize your reading desk mode and choose which tools appear in your workspace.
          </p>
        </div>

        <WorkspaceModeSettingsCard />
      </main>
    );
  }

  return (
    <main className="w-full space-y-6">
      <div className="border-b border-[var(--border)] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Account &amp; Privacy
        </p>
        <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
          Profile
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Manage your profile details, private vault storage, and GDPR export or deletion controls.
        </p>
      </div>

      {loading ? (
        <div className="shadow-classic-card rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Checking session status...
        </div>
      ) : !user ? (
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] items-start">
          <div className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
              <User className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[var(--text)]">
              You are browsing as a guest
            </h2>
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              Sign in or create a free private vault to sync reading progress across devices,
              update your profile name, and download your encrypted account archive.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/login"
                onClick={(e) => {
                  if (onOpenAuth) {
                    e.preventDefault();
                    onOpenAuth("login");
                  }
                }}
                className="inline-flex min-h-[42px] items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                Log in
              </Link>
              <Link
                href="/register"
                onClick={(e) => {
                  if (onOpenAuth) {
                    e.preventDefault();
                    onOpenAuth("register");
                  }
                }}
                className="inline-flex min-h-[42px] items-center rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                Create free account
              </Link>
            </div>
          </div>

          <div className="space-y-5">
            <StorageMeter usedBytes={guestUsedBytes} maxBytes={100 * 1024 * 1024} isGuest />
            <div className="shadow-classic-card rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <ShieldCheck className="h-4 w-4" />
                <h3 className="font-serif text-base font-semibold text-[var(--text)]">
                  Private by Design
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                Your uploads, highlights, and vocabulary remain private and are never shared or used
                for model training.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] items-start">
          <div className="space-y-6">
            <form
              onSubmit={handleSaveProfile}
              className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6"
            >
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  name={user.fullName}
                  email={user.email}
                  avatarUrl={user.avatarUrl}
                  size={52}
                />
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[var(--text)]">Profile</h2>
                  <p className="text-xs text-[var(--muted)]">{user.plan} plan</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Email
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="break-all text-sm text-[var(--text)]">{user.email}</p>
                  {user.linkedProviders?.includes("google") && (
                    <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                      Google linked
                    </span>
                  )}
                  {user.hasPassword !== false && (
                    <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                      Password enabled
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label
                  htmlFor="settingsFullName"
                  className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]"
                >
                  Full name
                </label>
                <input
                  id="settingsFullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="mt-1.5 block w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
              {message && <p className="text-xs font-medium text-[var(--accent)]">{message}</p>}
              {error && <p className="text-xs font-medium text-[var(--danger-text)]">{error}</p>}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center rounded-[10px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save changes"}
              </button>
            </form>

            <div className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
              <h2 className="font-serif text-xl font-semibold text-[var(--text)]">
                Data &amp; Privacy (GDPR)
              </h2>
              <p className="text-sm text-[var(--muted)]">
                Download a complete JSON copy of your profile and library metadata, or permanently
                delete your account.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleExportData}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <Download className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                  Export My Data
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 text-xs font-semibold text-[var(--danger-text)]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  Delete Account
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <StorageMeter
              usedBytes={user.usedStorageBytes}
              maxBytes={user.maxStorageBytes}
              trialDaysLeft={trialDaysLeft}
              trialExpired={user.trialExpired}
            />

            <div className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                  <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                    Membership &amp; Account Details
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isPaidMember
                      ? "border border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[var(--accent)]"
                      : user.trialExpired
                      ? "border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]"
                      : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]"
                  }`}
                >
                  {isPaidMember
                    ? `${user.plan} Member`
                    : user.isTrialActive
                    ? "7-Day Trial Active"
                    : user.trialExpired
                    ? "Trial Ended"
                    : `${user.plan} Plan`}
                </span>
              </div>

              <dl className="divide-y divide-[var(--border)]/70 text-xs">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--muted)]">Current plan</dt>
                  <dd className="font-semibold text-[var(--text)]">{user.plan}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--muted)]">Cloud vault quota</dt>
                  <dd className="font-mono font-semibold text-[var(--text)]">
                    {formatBytes(user.maxStorageBytes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--muted)]">Max file size</dt>
                  <dd className="font-mono font-semibold text-[var(--text)]">
                    {formatBytes(user.maxFileSizeBytes)} / book
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--muted)]">Synced books</dt>
                  <dd className="font-mono font-semibold text-[var(--text)]">
                    {libSnap.books.length} {libSnap.books.length === 1 ? "book" : "books"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--muted)]">Email status</dt>
                  <dd className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                    {user.isEmailVerified && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    )}
                    {user.isEmailVerified ? "Verified" : "Pending verification"}
                  </dd>
                </div>
                {!isPaidMember && formattedTrialEnd && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[var(--muted)]">
                      {user.trialExpired ? "Trial ended" : "Trial ends"}
                    </dt>
                    <dd className="font-mono text-[var(--text)]">{formattedTrialEnd}</dd>
                  </div>
                )}
                {user.currentDevice && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[var(--muted)]">Active device</dt>
                    <dd className="truncate max-w-[180px] text-right font-medium text-[var(--text)]">
                      {user.currentDevice}
                    </dd>
                  </div>
                )}
                {formattedLastSignIn && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[var(--muted)]">Last sign-in</dt>
                    <dd className="font-mono text-[var(--text)]">{formattedLastSignIn}</dd>
                  </div>
                )}
              </dl>

              {onOpenBilling ? (
                <button
                  type="button"
                  onClick={onOpenBilling}
                  className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <CreditCard className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{isPaidMember ? "Manage Billing & Plan" : "Upgrade to Membership"}</span>
                </button>
              ) : (
                <Link
                  href="/dashboard?section=billing"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <CreditCard className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{isPaidMember ? "Manage Billing & Plan" : "Upgrade to Membership"}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete your account?"
        description="Permanently delete your account and all uploaded books? This cannot be undone."
        confirmLabel="Delete Account"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void executeDeleteAccount();
        }}
      />
    </main>
  );
}
