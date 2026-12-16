import Image from "next/image";
import type { CSSProperties } from "react";

export function SankalpLogo({
  compact = false,
  size = 40,
}: {
  compact?: boolean;
  size?: number;
}) {
  const mobileHeight = compact
    ? Math.max(40, Math.round(size * 1.15))
    : Math.max(46, Math.round(size * 1.25));
  const desktopHeight = compact
    ? Math.max(46, Math.round(size * 1.35))
    : Math.max(54, Math.round(size * 1.52));
  const imgWidth = Math.round((desktopHeight * 774) / 434);

  return (
    <span className="inline-flex items-center select-none">
      <Image
        src="/images/sankalp-reader-logo.png"
        alt="Sankalp Reader"
        width={imgWidth}
        height={desktopHeight}
        unoptimized
        priority
        style={
          {
            "--logo-h": `${mobileHeight}px`,
            "--logo-h-sm": `${desktopHeight}px`,
          } as CSSProperties
        }
        className="h-[var(--logo-h)] sm:h-[var(--logo-h-sm)] w-auto shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.14)]"
      />
    </span>
  );
}
