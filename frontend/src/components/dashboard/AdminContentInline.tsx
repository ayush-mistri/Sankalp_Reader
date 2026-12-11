"use client";

import { Activity, Database, HardDrive, Shield, Users } from "lucide-react";

const METRICS = [
  { label: "Total Users", value: "42", sub: "Active accounts", icon: Users },
  { label: "Storage Used", value: "1.4 GB", sub: "Across R2 vault", icon: HardDrive },
  { label: "Monthly Revenue", value: "₹1,490", sub: "Active subscriptions", icon: Activity },
  { label: "Takedowns / Errors", value: "0 / 0", sub: "Last 30 days", icon: Shield },
];

export function AdminContentInline() {
  return (
    <main className="w-full space-y-6">
      <div className="border-b border-[var(--border)] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Operations
        </p>
        <h1 className="mt-1 font-serif text-[28px] sm:text-[34px] font-semibold leading-tight text-[var(--text)]">
          Admin Overview
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Snapshot of registered readers, vault consumption, revenue, and compliance health.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {METRICS.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.label}
              className="shadow-classic-card hover-lift rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                  {m.label}
                </p>
                <Icon className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-[var(--text)] tabular-nums">
                {m.value}
              </p>
              <p className="mt-1 text-xs text-[var(--accent)]">{m.sub}</p>
            </div>
          );
        })}
      </div>

      <section className="shadow-classic-card space-y-4 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-2 text-[var(--accent)]">
          <Database className="h-4 w-4" strokeWidth={1.75} />
          <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
            Infrastructure Health
          </h2>
        </div>

        <div className="divide-y divide-[var(--border)] text-xs">
          {[
            { name: "ASP.NET Core Web API", detail: "Modular monolith · JWT + Rate limiting", status: "Healthy" },
            { name: "Primary Database", detail: "PostgreSQL (Neon) / Dev InMemory fallback", status: "Connected" },
            { name: "Object Storage", detail: "Cloudflare R2 / LocalDev disk adapter", status: "Ready" },
            { name: "Transactional Mail", detail: "Resend verification & revision reminders", status: "Configured" },
          ].map((row) => (
            <div key={row.name} className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <div>
                <p className="font-semibold text-[var(--text)]">{row.name}</p>
                <p className="text-[var(--muted)]">{row.detail}</p>
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 font-semibold text-[var(--accent)]">
                {row.status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
