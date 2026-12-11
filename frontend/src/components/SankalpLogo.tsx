export function SankalpLogo({ compact = false, size = 28 }: { compact?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none text-[var(--text)]">
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M5 7.5C5 6.67 5.67 6 6.5 6H14.5C15.33 6 16 6.67 16 7.5V25.5C14.8 24.7 13 24.5 11.5 24.5H6.5C5.67 24.5 5 23.83 5 23V7.5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M27 7.5C27 6.67 26.33 6 25.5 6H17.5C16.67 6 16 6.67 16 7.5V25.5C17.2 24.7 19 24.5 20.5 24.5H25.5C26.33 24.5 27 23.83 27 23V7.5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M20.5 6V15.5L22.5 13.75L24.5 15.5V6" fill="var(--accent)" />
      </svg>
      <span className="flex items-baseline gap-1.5">
        <span className="font-serif text-xl font-semibold tracking-tight">
          Sankalp
        </span>
        {!compact && (
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Reader
          </span>
        )}
      </span>
    </span>
  );
}
