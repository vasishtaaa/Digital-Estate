import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function FieldLabel({ className, ...props }: ComponentPropsWithRef<"label">) {
  return <label className={cn("mb-2 block text-sm font-medium text-ink", className)} {...props} />;
}
