import React from "react";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: number;
  markRef?: React.Ref<SVGSVGElement>;
  anchor?: boolean;
}

export function VaultMarkPaths() {
  return (
    <>
      <path className="estate-left" d="M5 62V31A27 27 0 0 1 22.5 5.73L25 15.5A17 17 0 0 0 15 31V62Z" />
      <path className="estate-right" d="M59 62V31A27 27 0 0 0 41.5 5.73L39 15.5A17 17 0 0 1 49 31V62Z" />
      <path className="estate-keystone" d="M25 2H39L35.8 13.5H28.2Z" />
      <path className="estate-keyhole" d="M30 39.03a4.5 4.5 0 1 1 4 0V46H30Z" />
    </>
  );
}

export function DigitalEstateName() {
  return (
    <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
      DigitalEstate
    </span>
  );
}

export function DigitalEstateLogo({
  className,
  showWordmark = true,
  size = 32,
  markRef,
  anchor = false,
}: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        ref={markRef}
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        data-de-logo-mark={anchor ? "true" : undefined}
        className="shrink-0"
      >
        <g className="fill-accent">
          <VaultMarkPaths />
        </g>
      </svg>
      {showWordmark && (
        <span
          data-de-logo-wordmark={anchor ? "true" : undefined}
          className="flex flex-col leading-none"
        >
          <DigitalEstateName />
          <span className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-accent">
            Legacy Vault
          </span>
        </span>
      )}
    </span>
  );
}
