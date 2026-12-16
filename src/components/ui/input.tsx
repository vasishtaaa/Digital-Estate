import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentPropsWithRef<"input">) {
  return <input className={cn("w-full rounded-lg border border-line-strong bg-surface-muted px-3 py-2 text-sm text-ink placeholder:text-ink-muted disabled:opacity-55 aria-invalid:border-danger", className)} {...props} />;
}
