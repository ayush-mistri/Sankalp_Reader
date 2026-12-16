"use client";

import {
  BookOpen,
  Database,
  HardDrive,
  RefreshCw,
  Shield,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { apiFetch, formatBytes } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";
import type { AdminOverviewResponse, HealthStatusResponse } from "@/lib/types";

interface AdminFetchResult {
  overview: AdminOverviewResponse | null;
  health: HealthStatusResponse | null;
  error: string | null;
}

async function fetchAdminSnapshot(): Promise<AdminFetchResult> {
  try {
    const overviewRes = await apiFetch<AdminOverviewResponse>("/api/admin/overview");
    return { overview: overviewRes, health: null, error: null };
  } catch (err) {
    const error =
      err instanceof Error
        ? err.message
        : "Could not load live admin metrics. Check backend connection.";
    let health: HealthStatusResponse | null = null;
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        health = (await res.json()) as HealthStatusResponse;
      }
    } catch {
      health = null;
    }
    return { overview: null, health, error };
  }
}

export function AdminContentInline() {
  const { user } = useAuthSession();
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [health, setHealth] = useState<HealthStatusResponse | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let active = true;
    void fetchAdminSnapshot().then((result) => {
      if (!active) return;
      setOverview(result.overview);
      setHealth(result.health);
      setError(result.error);
      setHasLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [user?.isAdmin]);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    const result = await fetchAdminSnapshot();
    setOverview(result.overview);
    setHealth(result.health);
    setError(result.error);
    setHasLoaded(true);
    setRefreshing(false);
  }

  const loading = refreshing || (Boolean(user?.isAdmin) && !hasLoaded);

  if (!user?.isAdmin) {
    return (
      <main className="w-full space-y-4">
        <div className="shadow-classic-card rounded-[16px] border border-[var(--danger-border)] bg-[var(--danger-bg)] p-6 text-sm text-[var(--danger-text)]">
          <p className="font-serif text-lg font-semibold">Admin Access Restricted</p>
          <p className="mt-1 opacity-90">
            This operations view is locked to the verified Sankalp Reader administrator account.
          </p>
        </div>
      </main>
    );
  }

  const metricCards = [
    {
      label: "Registered Users",
      value: overview ? `${overview.totalUsers}` : "—",
      sub: overview ? `${overview.verifiedUsers} email verified` : "Awaiting API",
      icon: Users,
    },
    {
      label: "Uploaded Books",
      value: overview ? `${overview.totalBooks}` : "—",
      sub: overview ? `${overview.trashedBooks} in Trash` : "Awaiting API",
      icon: BookOpen,
    },
    {
      label: "Cloud Vault Used",
      value: overview ? formatBytes(overview.totalStorageBytes) : "—",
      sub: overview
        ? overview.storageMode === "cloudflare-r2"
          ? "Cloudflare R2"
          : "Local Dev Disk"
        : "Awaiting API",
      icon: HardDrive,
    },
    {
      label: "Payment Intents",
      value: overview ? `${overview.paymentOrdersCount}` : "—",
      sub: "Gateway parked",
      icon: Shield,
    },
  ];

  const dbMode = overview?.databaseMode ?? health?.databaseMode ?? "unknown";
  const storageMode = overview?.storageMode ?? health?.storageMode ?? "unknown";
  const envName = overview?.environment ?? health?.environment ?? "unknown";

  const infraRows = [
    {
      name: "ASP.NET Core Web API",
      detail: `Environment: ${envName}`,
      status: overview || health ? "Online" : "Offline",
      ok: Boolean(overview || health),
    },
    {
      name: "Primary Database",
      detail:
        dbMode === "postgresql"
          ? "PostgreSQL (Neon)"
          : dbMode === "in-memory"
            ? "EF Core In-Memory (Development fallback)"
            : "Status unavailable",
      status: overview
        ? overview.databaseConnected
          ? dbMode === "postgresql"
            ? "Connected"
            : "Dev In-Memory"
          : "Disconnected"
        : health
          ? dbMode === "postgresql"
            ? "Configured"
            : "Dev In-Memory"
          : "Unreachable",
      ok: Boolean(overview?.databaseConnected || health),
    },
    {
      name: "Object Storage",
      detail:
        storageMode === "cloudflare-r2"
          ? "Cloudflare R2 bucket"
          : storageMode === "local-disk"
            ? "Local disk fallback (dev only)"
            : "Status unavailable",
      status:
        storageMode === "cloudflare-r2"
          ? "Connected"
          : storageMode === "local-disk"
            ? "Local Fallback"
            : "Pending",
      ok: storageMode === "cloudflare-r2",
    },
    {
      name: "Transactional Email (Resend)",
      detail: overview?.emailConfigured
        ? "Resend API key configured"
        : "No Resend API key set — logs links in dev console",
      status: overview?.emailConfigured ? "Configured" : "Dev Fallback",
      ok: Boolean(overview?.emailConfigured),
    },
    {
      name: "Google Sign-In (OAuth)",
      detail: overview?.googleOAuthConfigured
        ? "Google OAuth Client ID & Secret loaded"
        : "Google OAuth keys not loaded in configuration",
      status: overview?.googleOAuthConfigured ? "Configured" : "Not Configured",
      ok: Boolean(overview?.googleOAuthConfigured),
    },
  ];

  return (
    <main className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4 sm:pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Operations · {overview?.adminEmail ?? user.email}
          </p>
          <h1 className="mt-1 font-serif text-[24px] sm:text-[32px] lg:text-[34px] font-semibold leading-tight text-[var(--text)]">
            Admin Overview
          </h1>
          <p className="mt-1 text-[13px] sm:text-[14px] text-[var(--muted)]">
            Live account counts, vault consumption, and backend integration status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loading}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[var(--accent)] ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Checking..." : "Refresh"}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-xs text-[var(--danger-text)]"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {metricCards.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.label}
              className="shadow-classic-card hover-lift rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-5"
            >
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.12em] text-[var(--muted)]">
                  {m.label}
                </p>
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
              </div>
              <p className="mt-1.5 sm:mt-2 font-serif text-xl sm:text-3xl font-bold text-[var(--text)] tabular-nums">
                {m.value}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[var(--accent)]">{m.sub}</p>
            </div>
          );
        })}
      </div>

      <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[var(--accent)]">
            <Database className="h-4 w-4" strokeWidth={1.75} />
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              Infrastructure Status
            </h2>
          </div>
          {overview?.checkedAtUtc && (
            <span className="text-[11px] text-[var(--muted)]">
              Checked {new Date(overview.checkedAtUtc).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="divide-y divide-[var(--border)] text-xs">
          {infraRows.map((row) => (
            <div key={row.name} className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <div>
                <p className="font-semibold text-[var(--text)]">{row.name}</p>
                <p className="text-[var(--muted)]">{row.detail}</p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 font-semibold ${
                  row.ok
                    ? "border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--panel-bg)] text-[var(--muted)]"
                }`}
              >
                {row.status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
