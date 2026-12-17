import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

import { ChevronDown } from "lucide-react";

export function NativeSelect({ className, ...props }: ComponentPropsWithRef<"select">) {
  return (
    <span className="relative block">
      <select className={cn("de-control de-field appearance-none pr-9", className)} {...props} />
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
    </span>
  );
}
