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
          d="M12 58V29a20 20 0 0 1 40 0v29"
          stroke="#EFCB7D"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path d="M32 20v-8" stroke="#EFCB7D" strokeWidth="5" strokeLinecap="round" />
        <circle cx="32" cy="29" r="4" fill="#EFCB7D" />
        <path d="M30 32h4l2 11h-8l2-11Z" fill="#EFCB7D" />
      </svg>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
            DigitalEstate
          </span>
        </span>
      )}
    </span>
  );
}
