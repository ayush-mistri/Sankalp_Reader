"use client";

import Image from "next/image";
import { User } from "lucide-react";
import { useState } from "react";

interface UserAvatarProps {
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || "").trim() || (email || "").trim();
  if (!source) return "";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function UserAvatar({
  name,
  email,
  avatarUrl,
  size = 28,
  className = "",
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const normalizedUrl = avatarUrl?.trim() || "";
  const canRenderImage = Boolean(normalizedUrl) && failedSrc !== normalizedUrl;
  const initials = getInitials(name, email);

  if (canRenderImage) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`relative inline-flex shrink-0 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface-2)] ${className}`}
      >
        <Image
          src={normalizedUrl}
          alt={name ? `${name} profile picture` : "Profile picture"}
          width={size}
          height={size}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(normalizedUrl)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-semibold text-[var(--accent-fg)] ${className}`}
    >
      {initials ? (
        <span>{initials}</span>
      ) : (
        <User style={{ width: Math.round(size * 0.52), height: Math.round(size * 0.52) }} strokeWidth={2} />
      )}
    </span>
  );
}
