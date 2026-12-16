import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

import { ChevronDown } from "lucide-react";

export function NativeSelect({ className, ...props }: ComponentPropsWithRef<"select">) {
  return (
    <span className="relative block">
      <select className={cn("w-full appearance-none rounded-lg border border-line-strong bg-surface-muted py-2 pl-3 pr-8 text-sm text-ink", className)} {...props} />
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
    </span>
  );
}
