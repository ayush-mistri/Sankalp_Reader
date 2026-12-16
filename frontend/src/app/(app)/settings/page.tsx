"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Trash2, User } from "lucide-react";
import { FormEvent, useState } from "react";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { StorageMeter } from "@/components/ui/StorageMeter";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, setAuthSession, updateAuthUser } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";

export default function SettingsPage() {
  const router = useRouter();
  const { user, checked } = useAuthSession();
  const [editedName, setEditedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      if (!res.ok) throw new Error("Sign in to export your data.");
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

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-12 text-sm text-[#3F6B55]">
        Loading settings...
      </main>
    );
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
            <span className="hidden xs:inline">Back to </span>Dashboard
          </Link>
          <span className="truncate font-serif text-base sm:text-lg font-semibold">Account &amp; Settings</span>
          <div className="hidden sm:block sm:w-24" />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-8 space-y-6">
        {!user ? (
          <div className="rounded-[20px] border border-[#D3E8DA] bg-[#F3FAF5] p-6 text-center space-y-4">
            <User className="mx-auto h-8 w-8 text-[#14804A]" strokeWidth={1.75} />
            <h1 className="font-serif text-2xl font-semibold">You are browsing as a guest</h1>
            <p className="text-sm text-[#3F6B55]">
              Sign in or create a free account to save your profile, export your data, and sync books across devices.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-[12px] border border-[#D3E8DA] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#0F3D2A]"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[#14804A] px-5 text-sm font-semibold text-[#FFFFFF]"
              >
                Sign up free
              </Link>
            </div>
          </div>
        ) : (
          <>
            <StorageMeter
              usedBytes={user.usedStorageBytes}
              maxBytes={user.maxStorageBytes}
            />

            <form
              onSubmit={handleSaveProfile}
              className="rounded-[20px] border border-[#D3E8DA] bg-[#FFFFFF] p-6 space-y-4"
            >
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  name={user.fullName}
                  email={user.email}
                  avatarUrl={user.avatarUrl}
                  size={52}
                />
                <div>
                  <h2 className="font-serif text-xl font-semibold">Profile</h2>
                  <p className="text-xs text-[#3F6B55]">{user.plan} plan</p>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#3F6B55]">
                  Email
                </label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="break-all text-sm text-[#0F3D2A]">{user.email}</p>
                  {user.linkedProviders?.includes("google") && (
                    <span className="inline-flex items-center rounded-full border border-[#D3E8DA] bg-[#F3FAF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F3D2A]">
                      Google linked
                    </span>
                  )}
                  {user.hasPassword !== false && (
                    <span className="inline-flex items-center rounded-full border border-[#D3E8DA] bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-medium text-[#3F6B55]">
                      Password enabled
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label htmlFor="fullName" className="block text-xs font-semibold uppercase tracking-wider text-[#3F6B55]">
                  Full name
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="mt-1.5 block w-full rounded-[12px] border border-[#D3E8DA] bg-[#F3FAF5] px-3.5 py-2.5 text-sm text-[#0F3D2A] focus:border-[#14804A] focus:outline-none"
                />
              </div>
              {message && <p className="text-xs font-medium text-[#14804A]">{message}</p>}
              {error && <p className="text-xs font-medium text-red-700">{error}</p>}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[#14804A] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0F6B40] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save changes"}
              </button>
            </form>

            <div className="rounded-[20px] border border-[#D3E8DA] bg-[#FFFFFF] p-6 space-y-4">
              <h2 className="font-serif text-xl font-semibold">Data &amp; Privacy (GDPR)</h2>
              <p className="text-sm text-[#3F6B55]">
                Download a complete JSON copy of your profile and library metadata, or permanently delete your account.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleExportData}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[#D3E8DA] bg-[#F3FAF5] px-4 text-sm font-semibold text-[#0F3D2A] hover:border-[#14804A]"
                >
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  Export My Data
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-800 hover:bg-red-100"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  Delete Account
                </button>
              </div>
            </div>
          </>
        )}
      </main>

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
    </div>
  );
}
