"use client";

import { RotateCcw, ShieldCheck } from "lucide-react";
import {
  resetWorkspaceDefaults,
  toggleWorkspaceFeature,
  useWorkspacePrefs,
  WORKSPACE_FEATURE_META,
  type WorkspaceFeatureCategory,
} from "@/lib/workspaceModeStore";

const CATEGORY_SECTIONS: {
  id: WorkspaceFeatureCategory;
  title: string;
  subtitle: string;
}[] = [
  {
    id: "sidebar",
    title: "Sidebar Navigation",
    subtitle: "Overview and Library always stay visible; toggle optional tabs below.",
  },
  {
    id: "dashboard",
    title: "Overview Dashboard Cards",
    subtitle: "Choose which cards and charts appear on your Overview screen.",
  },
  {
    id: "reader",
    title: "Reader Tools",
    subtitle: "Choose which reading and study tools appear inside the book reader.",
  },
];

export function WorkspaceModeSettingsCard() {
  const { prefs, hydrated } = useWorkspacePrefs();
  const features = prefs.features;

  return (
    <section className="shadow-classic-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h2 className="font-serif text-lg font-bold text-[var(--text)] sm:text-xl">
            Customize Sidebar &amp; Dashboard
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
            Start with the default setup and hide or show any sidebar tab, dashboard card, or reader tool anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={() => resetWorkspaceDefaults()}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Reset to Default</span>
        </button>
      </div>

      {CATEGORY_SECTIONS.map((section) => {
        const items = WORKSPACE_FEATURE_META.filter((m) => m.category === section.id);
        return (
          <div key={section.id} className="space-y-2.5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--eyebrow)]">
                {section.title}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--muted)]">{section.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {items.map((item) => {
                const enabled = hydrated ? features[item.key] : true;
                return (
                  <div
                    key={item.key}
                    className="flex items-start justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text)]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
                        {item.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Toggle ${item.label}`}
                      onClick={() => toggleWorkspaceFeature(item.key)}
                      className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        enabled
                          ? "border-[var(--accent)] bg-[var(--accent)]"
                          : "border-[var(--border)] bg-[var(--surface)]"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                          enabled ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Non-destructive Storage Guarantee */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5 text-xs text-[var(--muted)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>
          <strong className="font-semibold text-[var(--text)]">
            Non-destructive customization:
          </strong>{" "}
          hiding a card or tab only declutters your view. All books, streaks, highlights, and game scores remain safely stored.
        </span>
      </div>
    </section>
  );
}
