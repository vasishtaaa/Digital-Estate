import React from "react";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: number;
}

export function DigitalEstateLogo({
  className,
  showWordmark = true,
  size = 32,
}: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M21 5H43L59 21V43L43 59H21L5 43V21L21 5Z"
          className="fill-zinc-950 dark:fill-zinc-900 stroke-zinc-700 dark:stroke-zinc-700"
          strokeWidth="2"
        />
        <path
          d="M23.5 11H40.5L53 23.5V40.5L40.5 53H23.5L11 40.5V23.5L23.5 11Z"
          stroke="var(--logo-accent, #10B981)"
          strokeWidth="1.75"
          strokeOpacity="0.75"
        />
        <path
          d="M32 19L43 37H21L32 19Z"
          stroke="var(--logo-accent, #10B981)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="19" r="3.2" fill="var(--logo-accent, #10B981)" />
        <circle cx="21" cy="37" r="3" fill="#FAFAFA" stroke="var(--logo-accent, #10B981)" strokeWidth="1.5" />
        <circle cx="43" cy="37" r="3" fill="#FAFAFA" stroke="var(--logo-accent, #10B981)" strokeWidth="1.5" />
        <rect x="29.5" y="39.5" width="5" height="7.5" rx="2.5" fill="var(--logo-accent, #10B981)" />
      </svg>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            DigitalEstate
          </span>
          <span className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-accent">
            Legacy Vault
          </span>
        </span>
      )}
    </span>
  );
}
