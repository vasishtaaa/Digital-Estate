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
        <rect x="3" y="3" width="58" height="58" rx="17" className="fill-accent" />
        <g className="stroke-on-accent" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M25 15h19a4 4 0 0 1 4 4v24" opacity=".65" />
          <path d="M34 22H21a4 4 0 0 0-4 4v19a4 4 0 0 0 4 4h16a4 4 0 0 0 4-4V29l-7-7Z" pathLength="1" className="estate-brand-page" />
          <path d="M34 22v7h7M24 36h10m-10 6h7" />
        </g>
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
