import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export const badgeTones = {
  emerald: "bg-accent-soft text-accent border-transparent",
  amber: "bg-brass-soft text-brass border-transparent",
  rose: "bg-danger-soft text-danger border-transparent",
  sky: "bg-info-soft text-info border-transparent",
  zinc: "bg-surface-muted text-ink-muted border-line",
};

export type BadgeTone = keyof typeof badgeTones;

export function Badge({ children, className, tone = "zinc", ...props }: ComponentPropsWithRef<"span"> & { tone?: BadgeTone }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium", badgeTones[tone], className)} {...props}>
      {children}
    </span>
  );
}
