import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function Kbd({ className, ...props }: ComponentPropsWithRef<"kbd">) {
  return <kbd className={cn("inline-flex items-center rounded border border-line-strong bg-surface-muted px-1.5 font-mono text-xs text-ink-muted", className)} {...props} />;
}
