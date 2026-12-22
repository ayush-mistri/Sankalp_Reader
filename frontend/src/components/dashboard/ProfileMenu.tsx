"use client";

import Link from "next/link";
import {
  ChevronDown,
  CreditCard,
  HelpCircle,
  LogIn,
  LogOut,
  Settings,
  Shield,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { UserAvatar } from "@/components/auth/UserAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { logoutSession } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";

export type ProfileSection = "profile" | "settings" | "billing" | "help" | "admin";

interface ProfileMenuProps {
  activeSection?: ProfileSection | null;
  onSelectSection?: (section: ProfileSection) => void;
  onOpenAuth?: () => void;
}

const MENU_ITEMS: {
  id: ProfileSection;
  label: string;
  href: string;
  icon: typeof Settings;
  adminOnly?: boolean;
}[] = [
  { id: "settings", label: "Settings & Preferences", href: "/settings", icon: Settings },
  { id: "billing", label: "Billing & Plan", href: "/billing", icon: CreditCard },
  { id: "help", label: "Help & Legal", href: "/dashboard?section=help", icon: HelpCircle },
  { id: "admin", label: "Admin Overview", href: "/dashboard?section=admin", icon: Shield, adminOnly: true },
];

export function ProfileMenu({
  activeSection = null,
  onSelectSection,
  onOpenAuth,
}: ProfileMenuProps) {
  const { user } = useAuthSession();
  const [open, setOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const displayName = user?.fullName?.trim()
    ? user.fullName.trim().split(/\s+/)[0]
    : "Profile";

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] pl-1.5 pr-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
      >
        <UserAvatar
          name={user?.fullName}
          email={user?.email}
          avatarUrl={user?.avatarUrl}
          size={28}
        />
        <span className="max-w-[72px] sm:max-w-[120px] truncate">{displayName}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
      </button>

      {open && (
        <div
          role="menu"
          className="dialog-enter shadow-classic-card absolute right-0 z-50 mt-2 w-60 max-w-[calc(100vw-1.5rem)] max-h-[min(75dvh,28rem)] overflow-y-auto rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-1.5"
        >
          {user &&
            (onSelectSection ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectSection("profile");
                  setOpen(false);
                }}
                className={`mb-1.5 flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border-b border-[var(--border)] px-3 py-2.5 text-left transition-colors ${
                  activeSection === "profile"
                    ? "bg-[var(--surface-2)]"
                    : "hover:bg-[var(--surface-2)]"
                }`}
              >
                <UserAvatar
                  name={user.fullName}
                  email={user.email}
                  avatarUrl={user.avatarUrl}
                  size={34}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[var(--text)]">
                    {user.fullName}
                  </p>
                  <p className="truncate text-[11px] text-[var(--muted)]">{user.email}</p>
                </div>
              </button>
            ) : (
              <Link
                href="/dashboard?section=profile"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="mb-1.5 flex items-center gap-2.5 rounded-[10px] border-b border-[var(--border)] px-3 py-2.5 hover:bg-[var(--surface-2)]"
              >
                <UserAvatar
                  name={user.fullName}
                  email={user.email}
                  avatarUrl={user.avatarUrl}
                  size={34}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[var(--text)]">
                    {user.fullName}
                  </p>
                  <p className="truncate text-[11px] text-[var(--muted)]">{user.email}</p>
                </div>
              </Link>
            ))}

          {MENU_ITEMS.filter((item) => !item.adminOnly || Boolean(user?.isAdmin)).map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            if (onSelectSection) {
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectSection(item.id);
                    setOpen(false);
                  }}
                  className={`flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs font-semibold ${
                    active
                      ? "bg-[var(--surface-2)] text-[var(--accent)]"
                      : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <Icon className="h-4 w-4 text-[var(--accent)]" />
                  <span>{item.label}</span>
                </button>
              );
            }
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex min-h-[38px] items-center gap-2.5 rounded-[10px] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                <Icon className="h-4 w-4 text-[var(--accent)]" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {user ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setConfirmLogoutOpen(true);
              }}
              className="mt-1 flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 border-t border-[var(--border)] px-3 pt-2.5 pb-2 text-left text-xs font-semibold text-[var(--danger-text)] hover:bg-[var(--danger-bg)]/60 rounded-b-[10px]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          ) : onOpenAuth ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenAuth();
              }}
              className="mt-1 flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 border-t border-[var(--border)] px-3 pt-2.5 pb-2 text-left text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-2)] rounded-b-[10px]"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign in</span>
            </button>
          ) : (
            <Link
              href="/login"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="mt-1 flex min-h-[38px] w-full items-center gap-2.5 border-t border-[var(--border)] px-3 pt-2.5 pb-2 text-left text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-2)] rounded-b-[10px]"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign in</span>
            </Link>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign out?"
        description="Are you sure you want to sign out of your Sankalp Reader account?"
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          void logoutSession();
        }}
      />
    </div>
  );
}
