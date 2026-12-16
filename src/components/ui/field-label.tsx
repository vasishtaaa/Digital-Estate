import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function FieldLabel({ className, ...props }: ComponentPropsWithRef<"label">) {
  return <label className={cn("mb-1.5 block text-sm font-medium text-ink-muted", className)} {...props} />;
}
