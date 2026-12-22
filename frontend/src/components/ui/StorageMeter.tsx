import { AlertTriangle } from "lucide-react";
import { formatBytes } from "@/lib/api";

interface StorageMeterProps {
  usedBytes: number;
  maxBytes: number;
  isGuest?: boolean;
  trialDaysLeft?: number | null;
  trialExpired?: boolean;
}

export function StorageMeter({
  usedBytes,
  maxBytes,
  isGuest = false,
  trialDaysLeft = null,
  trialExpired = false,
}: StorageMeterProps) {
  const ratio = maxBytes > 0 ? usedBytes / maxBytes : 0;
  const percent = Math.min(100, Math.round(ratio * 100));
  const isFull = percent >= 100;
  const isWarning = percent >= 80 && percent < 100;

  return (
    <div className="shadow-classic-card rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--text)]">
          {isGuest ? "Free Vault Capacity" : "Private Vault Storage"}
        </span>
        <span className="font-mono tabular-nums text-[var(--muted)]">
          {formatBytes(usedBytes)} of {formatBytes(maxBytes)}
        </span>
      </div>

      {trialDaysLeft !== null && (
        <p className="mt-1.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
          7-day free trial · {trialDaysLeft} {trialDaysLeft === 1 ? "day" : "days"} left
        </p>
      )}
      {trialExpired && (
        <p className="mt-1.5 font-mono text-[11px] font-semibold text-[var(--danger-text)]">
          Trial ended · Upgrade to continue
        </p>
      )}

      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Storage used"
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]"
      >
        <div
          className={`h-full rounded-full ${
            isFull
              ? "bg-[#C85A5A]"
              : isWarning
              ? "bg-[#D99B26]"
              : "bg-[var(--accent)]"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {(isWarning || isFull) && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D99B26]" strokeWidth={1.75} />
          {isFull
            ? "Storage is full. Remove a book or upgrade to Premium (5 GB)."
            : "You've used over 80% of your storage."}
        </p>
      )}
    </div>
  );
}
