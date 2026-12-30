"use client";

import {
  BookOpen,
  CreditCard,
  Database,
  HardDrive,
  Lightbulb,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, formatBytes } from "@/lib/api";
import { useAuthSession } from "@/lib/useAuthSession";
import type {
  AdminOrderDto,
  AdminOverviewResponse,
  AdminSuggestionDto,
  AdminUserDto,
  HealthStatusResponse,
} from "@/lib/types";

export type AdminTab = "overview" | "users" | "orders" | "suggestions";

interface AdminFetchResult {
  overview: AdminOverviewResponse | null;
  users: AdminUserDto[];
  orders: AdminOrderDto[];
  suggestions: AdminSuggestionDto[];
  health: HealthStatusResponse | null;
  error: string | null;
}

async function fetchAdminSnapshot(): Promise<AdminFetchResult> {
  const [overviewRes, usersRes, ordersRes, suggestionsRes] = await Promise.allSettled([
    apiFetch<AdminOverviewResponse>("/api/admin/overview"),
    apiFetch<AdminUserDto[]>("/api/admin/users"),
    apiFetch<AdminOrderDto[]>("/api/admin/orders"),
    apiFetch<AdminSuggestionDto[]>("/api/admin/suggestions"),
  ]);

  const overview = overviewRes.status === "fulfilled" ? overviewRes.value : null;
  const users = usersRes.status === "fulfilled" ? usersRes.value : [];
  const orders = ordersRes.status === "fulfilled" ? ordersRes.value : [];
  const suggestions = suggestionsRes.status === "fulfilled" ? suggestionsRes.value : [];

  const firstRejected = [overviewRes, usersRes, ordersRes, suggestionsRes].find(
    (r): r is PromiseRejectedResult => r.status === "rejected"
  );

  if (overview || users.length > 0 || orders.length > 0 || suggestions.length > 0) {
    return {
      overview,
      users,
      orders,
      suggestions,
      health: null,
      error: firstRejected
        ? firstRejected.reason instanceof Error
          ? firstRejected.reason.message
          : "Some admin metrics could not be loaded."
        : null,
    };
  }

  const error =
    firstRejected?.reason instanceof Error
      ? firstRejected.reason.message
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
  return { overview: null, users: [], orders: [], suggestions: [], health, error };
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatOrderAmount(order: AdminOrderDto): string {
  if (order.currency.toUpperCase() === "USD") {
    return `$${(order.amountUsdCents / 100).toFixed(2)}`;
  }
  return `₹${order.amountInr.toLocaleString("en-IN")}`;
}

export function AdminContentInline({ activeTab = "overview" }: { activeTab?: AdminTab }) {
  const { user } = useAuthSession();
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [orders, setOrders] = useState<AdminOrderDto[]>([]);
  const [suggestions, setSuggestions] = useState<AdminSuggestionDto[]>([]);
  const [health, setHealth] = useState<HealthStatusResponse | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [userPlanFilter, setUserPlanFilter] = useState<"all" | "free" | "premium">("all");
  const [userVerifiedFilter, setUserVerifiedFilter] = useState<"all" | "verified" | "pending">("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<"all" | "paid" | "admin_grant" | "pending">("all");
  const [suggestionSearch, setSuggestionSearch] = useState("");
  const [suggestionStatusFilter, setSuggestionStatusFilter] = useState<"all" | "New" | "Reviewed" | "Resolved">("all");
  const [suggestionCategoryFilter, setSuggestionCategoryFilter] = useState<string>("all");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [updatingSuggestionId, setUpdatingSuggestionId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [deletingUser, setDeletingUser] = useState<AdminUserDto | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let active = true;
    void fetchAdminSnapshot().then((result) => {
      if (!active) return;
      setOverview(result.overview);
      setUsers(result.users);
      setOrders(result.orders);
      setSuggestions(result.suggestions);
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
    setUsers(result.users);
    setOrders(result.orders);
    setSuggestions(result.suggestions);
    setHealth(result.health);
    setError(result.error);
    setHasLoaded(true);
    setRefreshing(false);
  }

  async function handleToggleUserPlan(target: AdminUserDto) {
    const nextPlan = target.plan.toLowerCase() === "premium" ? "Free" : "Premium";
    setUpdatingUserId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}/plan`, {
        method: "PATCH",
        body: JSON.stringify({ plan: nextPlan }),
      });
      await handleRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user plan.");
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function handleConfirmDeleteUser() {
    if (!deletingUser) return;
    setConfirmingDelete(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${deletingUser.id}`, {
        method: "DELETE",
      });
      setDeletingUser(null);
      await handleRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user.");
    } finally {
      setConfirmingDelete(false);
    }
  }

  async function handleUpdateSuggestionStatus(
    target: AdminSuggestionDto,
    nextStatus: string
  ) {
    setUpdatingSuggestionId(target.id);
    try {
      await apiFetch(`/api/admin/suggestions/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setSuggestions((prev) =>
        prev.map((s) => (s.id === target.id ? { ...s, status: nextStatus } : s))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update suggestion status.");
    } finally {
      setUpdatingSuggestionId(null);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userPlanFilter === "free" && u.plan.toLowerCase() === "premium") return false;
      if (userPlanFilter === "premium" && u.plan.toLowerCase() !== "premium") return false;
      if (userVerifiedFilter === "verified" && !u.isEmailVerified) return false;
      if (userVerifiedFilter === "pending" && u.isEmailVerified) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.plan.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userPlanFilter, userVerifiedFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const isAdminGrant = o.plan.toLowerCase() === "admin_grant";
      const isPaid = o.status.toLowerCase() === "paid";
      if (orderStatusFilter === "paid" && (!isPaid || isAdminGrant)) return false;
      if (orderStatusFilter === "admin_grant" && !isAdminGrant) return false;
      if (orderStatusFilter === "pending" && isPaid) return false;
      if (!q) return true;
      return (
        o.payerEmail.toLowerCase().includes(q) ||
        o.plan.toLowerCase().includes(q) ||
        (o.gatewayOrderId ?? "").toLowerCase().includes(q) ||
        (o.gatewayPaymentId ?? "").toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredSuggestions = useMemo(() => {
    const q = suggestionSearch.trim().toLowerCase();
    return suggestions.filter((s) => {
      if (suggestionStatusFilter !== "all" && s.status !== suggestionStatusFilter) return false;
      if (
        suggestionCategoryFilter !== "all" &&
        s.category.toLowerCase() !== suggestionCategoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.message.toLowerCase().includes(q) ||
        (s.senderName ?? "").toLowerCase().includes(q) ||
        (s.senderEmail ?? "").toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [suggestions, suggestionSearch, suggestionStatusFilter, suggestionCategoryFilter]);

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
      sub: overview
        ? `${formatBytes(overview.totalStorageBytes)} · ${overview.trashedBooks} in Trash`
        : "Awaiting API",
      icon: BookOpen,
    },
    {
      label: "Total Earned",
      value: overview ? `₹${overview.totalRevenueInr.toLocaleString("en-IN")}` : "—",
      sub: overview
        ? `${overview.paidOrdersCount} paid · ${overview.paymentOrdersCount} total intents`
        : "Awaiting API",
      icon: CreditCard,
    },
    {
      label: "3rd-Party Charges",
      value: overview ? `₹${overview.estimatedGatewayFeeInr.toLocaleString("en-IN")}` : "—",
      sub: overview
        ? `Net: ₹${overview.netEarningsInr.toLocaleString("en-IN")} · 2.36% gateway`
        : "Awaiting API",
      icon: Lightbulb,
    },
  ];

  const storageUsed = overview?.totalStorageBytes ?? 0;
  const storageLimit = overview?.storageLimitBytes ?? 10 * 1024 * 1024 * 1024;
  const storageRemain = Math.max(0, storageLimit - storageUsed);
  const storagePct = storageLimit > 0 ? Math.min(100, (storageUsed / storageLimit) * 100) : 0;

  const dbUsed = overview?.databaseSizeBytes ?? 0;
  const dbLimit = overview?.databaseLimitBytes ?? 512 * 1024 * 1024;
  const dbRemain = Math.max(0, dbLimit - dbUsed);
  const dbPct = dbLimit > 0 ? Math.min(100, (dbUsed / dbLimit) * 100) : 0;

  const emailsSent = overview?.emailsSentToday ?? 0;
  const emailLimit = overview?.emailDailyLimit ?? 0;
  const emailRemain = emailLimit > 0 ? Math.max(0, emailLimit - emailsSent) : 0;
  const emailPct = emailLimit > 0 ? Math.min(100, (emailsSent / emailLimit) * 100) : 0;

  const thirdPartyChargeRows = [
    {
      service: "Razorpay Payment Gateway",
      detail: overview
        ? `2.36% (2% + 18% GST) on ₹${overview.totalRevenueInr.toLocaleString("en-IN")} (${overview.paidOrdersCount} paid orders)`
        : "2.36% per paid transaction",
      usedText: overview ? `₹${overview.estimatedGatewayFeeInr.toLocaleString("en-IN")} fee` : "—",
      remainText: overview ? `₹${overview.netEarningsInr.toLocaleString("en-IN")} net kept` : "—",
      pct:
        overview && overview.totalRevenueInr > 0
          ? Math.min(100, (overview.estimatedGatewayFeeInr / overview.totalRevenueInr) * 100)
          : 0,
    },
    {
      service: "Cloudflare R2 Object Storage",
      detail: `Free tier (${formatBytes(storageLimit)} total)`,
      usedText: `${formatBytes(storageUsed)} used`,
      remainText: `${formatBytes(storageRemain)} remaining`,
      pct: storagePct,
    },
    {
      service: "Neon PostgreSQL Database",
      detail: `Free tier (${formatBytes(dbLimit)} total)`,
      usedText: `${formatBytes(dbUsed)} used`,
      remainText: `${formatBytes(dbRemain)} remaining`,
      pct: dbPct,
    },
    {
      service: `Transactional Email (${overview?.emailProvider ?? "Brevo / SMTP"})`,
      detail: emailLimit > 0 ? `Daily free quota (${emailLimit} / day)` : "Dev console fallback",
      usedText: emailLimit > 0 ? `${emailsSent} sent today` : "0 sent",
      remainText: emailLimit > 0 ? `${emailRemain} remaining today` : "Unlimited (Dev)",
      pct: emailPct,
    },
  ];

  const dbMode = overview?.databaseMode ?? health?.databaseMode ?? "unknown";
  const storageMode = overview?.storageMode ?? health?.storageMode ?? "unknown";
  const envName = overview?.environment ?? health?.environment ?? "unknown";
  const emailProvider = overview?.emailProvider ?? (overview?.emailConfigured ? "Configured" : "Dev Console");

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
      name: `Transactional Email (${emailProvider})`,
      detail: overview?.emailConfigured
        ? `${emailProvider} mail delivery active`
        : "No email provider configured — logs codes in dev console",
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
            Admin Console · {overview?.adminEmail ?? user.email}
          </p>
          <h1 className="mt-1 font-serif text-[24px] sm:text-[32px] lg:text-[34px] font-semibold leading-tight text-[var(--text)]">
            {activeTab === "overview"
              ? "Admin Dashboard"
              : activeTab === "users"
                ? "Users"
                : activeTab === "orders"
                  ? "Orders"
                  : "Suggestions"}
          </h1>
          <p className="mt-1 text-[13px] sm:text-[14px] text-[var(--muted)]">
            {activeTab === "overview"
              ? "Live account counts, revenue summary, and backend integration status."
              : activeTab === "users"
                ? "Search registered users, inspect storage usage, and manage plans."
                : activeTab === "orders"
                  ? "Review Razorpay payment intents, completed orders, and revenue."
                  : "Read user feedback, bug reports, and attached screenshots."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loading}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[var(--accent)] ${loading ? "animate-spin" : ""}`}
          />
          <span>{loading ? "Refreshing..." : "Refresh"}</span>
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

      {/* Tab 1: Overview / Counts + Infrastructure */}
      {activeTab === "overview" && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {metricCards.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.label}
                  className="shadow-classic-card rounded-[14px] sm:rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.12em] text-[var(--muted)]">
                      {m.label}
                    </p>
                    <Icon
                      className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[var(--accent)]"
                      strokeWidth={1.75}
                    />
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
                <CreditCard className="h-4 w-4" strokeWidth={1.75} />
                <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                  Earnings &amp; Third-Party Charges
                </h2>
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                Net Earnings: ₹{overview ? overview.netEarningsInr.toLocaleString("en-IN") : "0"}
              </span>
            </div>

            <div className="divide-y divide-[var(--border)] text-xs">
              {thirdPartyChargeRows.map((row) => (
                <div
                  key={row.service}
                  className="space-y-2 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[var(--text)]">{row.service}</p>
                      <p className="text-[var(--muted)]">{row.detail}</p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-semibold tabular-nums">
                      <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[var(--text)]">
                        {row.usedText}
                      </span>
                      <span className="rounded-full border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald)]/10 px-2.5 py-0.5 text-[var(--accent-emerald)]">
                        {row.remainText}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all"
                      style={{ width: `${Math.max(row.pct > 0 ? 2 : 0, Math.round(row.pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent)]">
                <Database className="h-4 w-4" strokeWidth={1.75} />
                <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                  Infrastructure Status
                </h2>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Vault: {overview ? formatBytes(overview.totalStorageBytes) : "—"}
                </span>
                {overview?.checkedAtUtc && (
                  <span>Checked {new Date(overview.checkedAtUtc).toLocaleTimeString()}</span>
                )}
              </div>
            </div>

            <div className="divide-y divide-[var(--border)] text-xs">
              {infraRows.map((row) => (
                <div
                  key={row.name}
                  className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                >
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
        </>
      )}

      {/* Tab 2: Users Directory */}
      {activeTab === "users" && (
        <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              Registered Users ({filteredUsers.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
                {(["all", "free", "premium"] as const).map((planOpt) => (
                  <button
                    key={planOpt}
                    type="button"
                    onClick={() => setUserPlanFilter(planOpt)}
                    className={`cursor-pointer rounded-full px-3 py-1 capitalize transition-colors ${
                      userPlanFilter === planOpt
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {planOpt}
                  </button>
                ))}
              </div>
              <div className="flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
                {(["all", "verified", "pending"] as const).map((verOpt) => (
                  <button
                    key={verOpt}
                    type="button"
                    onClick={() => setUserVerifiedFilter(verOpt)}
                    className={`cursor-pointer rounded-full px-3 py-1 capitalize transition-colors ${
                      userVerifiedFilter === verOpt
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {verOpt}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or email..."
                  className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] py-2 pr-3 pl-9 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Verified</th>
                  <th className="py-2.5 px-3">Books</th>
                  <th className="py-2.5 px-3">Storage</th>
                  <th className="py-2.5 px-3">Joined</th>
                  <th className="py-2.5 px-3">Last Login</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[var(--muted)]">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isPrem = u.plan.toLowerCase() === "premium";
                    return (
                      <tr key={u.id} className="hover:bg-[var(--surface-2)]/50">
                        <td className="py-3 px-3">
                          <p className="font-semibold text-[var(--text)]">{u.fullName}</p>
                          <p className="text-[11px] text-[var(--muted)]">{u.email}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              isPrem
                                ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                                : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]"
                            }`}
                          >
                            {u.plan}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={
                              u.isEmailVerified
                                ? "font-semibold text-[var(--accent-emerald)]"
                                : "text-[var(--muted)]"
                            }
                          >
                            {u.isEmailVerified ? "Verified" : "Pending"}
                          </span>
                        </td>
                        <td className="py-3 px-3 tabular-nums text-[var(--text)]">
                          {u.booksCount}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-[var(--muted)]">
                          {formatBytes(u.usedStorageBytes)}
                        </td>
                        <td className="py-3 px-3 text-[var(--muted)]">
                          {formatDate(u.createdAtUtc)}
                        </td>
                        <td className="py-3 px-3 text-[var(--muted)]">
                          {formatDate(u.lastLoginAtUtc)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={updatingUserId === u.id}
                              onClick={() => void handleToggleUserPlan(u)}
                              className="cursor-pointer rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-50"
                            >
                              {updatingUserId === u.id
                                ? "Saving..."
                                : isPrem
                                  ? "Set Free"
                                  : "Set Premium"}
                            </button>
                            {u.email.toLowerCase() !== user.email.toLowerCase() && (
                              <button
                                type="button"
                                title={`Delete ${u.fullName}`}
                                aria-label={`Delete ${u.fullName}`}
                                onClick={() => setDeletingUser(u)}
                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--danger-text)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 3: Payment Orders */}
      {activeTab === "orders" && (
        <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
              Payment Orders ({filteredOrders.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "paid", label: "Paid" },
                    { id: "admin_grant", label: "Admin Grant" },
                    { id: "pending", label: "Pending" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOrderStatusFilter(opt.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 transition-colors ${
                      orderStatusFilter === opt.id
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order ID or email..."
                  className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] py-2 pr-3 pl-9 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  <th className="py-2.5 px-3">Order / Payment ID</th>
                  <th className="py-2.5 px-3">User Email</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--muted)]">
                      No payment orders recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o) => {
                    const isPaid = o.status.toLowerCase() === "paid";
                    return (
                      <tr key={o.id} className="hover:bg-[var(--surface-2)]/50">
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <p className="font-semibold text-[var(--text)]">
                            {o.gatewayOrderId || o.id.slice(0, 8).toUpperCase()}
                          </p>
                          {o.gatewayPaymentId && (
                            <p className="text-[10px] text-[var(--muted)]">{o.gatewayPaymentId}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[var(--text)]">{o.payerEmail}</td>
                        <td className="py-3 px-3 capitalize text-[var(--muted)]">{o.plan}</td>
                        <td className="py-3 px-3 font-semibold tabular-nums text-[var(--text)]">
                          {formatOrderAmount(o)}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              isPaid
                                ? "border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]"
                                : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]"
                            }`}
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap text-[var(--muted)]">
                          {formatDate(o.paidAtUtc || o.createdAtUtc)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 4: User Suggestions & Bug Reports */}
      {activeTab === "suggestions" && (
        <section className="min-w-0 space-y-4">
          <div className="shadow-classic-card flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] font-semibold">
                {(["all", "New", "Reviewed", "Resolved"] as const).map((statusOpt) => (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setSuggestionStatusFilter(statusOpt)}
                    className={`cursor-pointer rounded-full px-3 py-1 transition-colors ${
                      suggestionStatusFilter === statusOpt
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {statusOpt === "all" ? "All Status" : statusOpt}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter suggestions by category"
                value={suggestionCategoryFilter}
                onChange={(e) => setSuggestionCategoryFilter(e.target.value)}
                className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">All Categories</option>
                <option value="Feature Idea">Feature Idea</option>
                <option value="Bug Report">Bug Report</option>
                <option value="UI / Design">UI / Design</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={suggestionSearch}
                onChange={(e) => setSuggestionSearch(e.target.value)}
                placeholder="Search feedback or user..."
                className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] py-2 pr-3 pl-9 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {filteredSuggestions.length === 0 ? (
            <div className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
              <Lightbulb className="mx-auto h-7 w-7 text-[var(--muted)]/60" />
              <p className="mt-2 font-serif text-base font-semibold text-[var(--text)]">
                No matching suggestions
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Try clearing your filters or check back when readers submit feedback.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredSuggestions.map((s) => {
                const statusBadgeStyle =
                  s.status === "Resolved"
                    ? "border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]"
                    : s.status === "Reviewed"
                      ? "border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[var(--accent)]"
                      : "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400";
                const initial = (s.senderName || s.senderEmail || "R").charAt(0).toUpperCase();

                return (
                  <article
                    key={s.id}
                    className="shadow-classic-card flex min-w-0 flex-col justify-between gap-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="flex flex-1 items-center gap-2 min-w-0">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] font-serif text-xs font-bold text-[var(--accent)]">
                            {initial}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text)]">
                              {s.senderName || "Reader User"}
                            </p>
                            <p className="truncate text-[10px] text-[var(--muted)]">
                              {s.senderEmail || "No email"} · {formatDate(s.createdAtUtc)}
                            </p>
                          </div>
                        </div>

                        <select
                          aria-label="Update suggestion status"
                          disabled={updatingSuggestionId === s.id}
                          value={s.status}
                          onChange={(e) => void handleUpdateSuggestionStatus(s, e.target.value)}
                          className="shrink-0 cursor-pointer rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                        >
                          <option value="New">New</option>
                          <option value="Reviewed">Reviewed</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
                          {s.category}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusBadgeStyle}`}
                        >
                          {s.status}
                        </span>
                      </div>

                      <p className="line-clamp-4 break-words whitespace-pre-wrap rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)]/65 px-3 py-2 text-xs leading-relaxed text-[var(--text)]">
                        {s.message}
                      </p>
                    </div>

                    {s.attachmentDataUrl && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewAttachment({
                              url: s.attachmentDataUrl!,
                              name: s.attachmentFileName || "screenshot.png",
                            })
                          }
                          className="inline-flex w-full cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-1.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={s.attachmentDataUrl}
                            alt={s.attachmentFileName || "Attachment"}
                            className="h-8 w-12 shrink-0 rounded object-cover"
                          />
                          <span className="truncate">
                            Screenshot ({s.attachmentFileName || "image"})
                          </span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={deletingUser !== null}
        title="Delete User Account"
        description={
          deletingUser
            ? `Permanently delete ${deletingUser.fullName} (${deletingUser.email})? This will revoke their sessions and remove their account from active users.`
            : ""
        }
        confirmLabel={confirmingDelete ? "Deleting..." : "Delete User"}
        cancelLabel="Cancel"
        destructive
        onConfirm={() => void handleConfirmDeleteUser()}
        onCancel={() => setDeletingUser(null)}
      />

      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewAttachment(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-3xl overflow-auto rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <p className="text-xs font-semibold text-[var(--text)]">{previewAttachment.name}</p>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="cursor-pointer rounded-[8px] border border-[var(--border)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]"
              >
                Close
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewAttachment.url}
              alt={previewAttachment.name}
              className="max-h-[75vh] w-auto rounded-[10px]"
            />
          </div>
        </div>
      )}
    </main>
  );
}
