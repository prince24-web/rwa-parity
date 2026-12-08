"use client";

import { useState } from "react";

interface TokenAvatarProps {
  src?: string | null;
  symbol: string;
  size?: "sm" | "md" | "lg";
}

export function TokenAvatar({ src, symbol, size = "md" }: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === "sm"
      ? "h-7 w-7 text-[11px]"
      : size === "lg"
        ? "h-11 w-11 text-sm"
        : "h-9 w-9 text-xs";

  if (!src || failed) {
    return (
      <div
        className={`${dims} shrink-0 rounded-full bg-[#2A2A31] border border-white/[0.08] flex items-center justify-center font-semibold tracking-tight text-[#E4E4EC] select-none`}
      >
        {symbol.slice(0, 3).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={symbol}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${dims} shrink-0 rounded-full bg-[#252529] object-cover ring-1 ring-white/[0.08]`}
    />
  );
}
