import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/utils";

type StatProps = ComponentPropsWithRef<"div"> & { label: ReactNode; value: ReactNode; detail?: ReactNode };

export function Stat({ label, value, detail, className, ...props }: StatProps) {
  return (
    <div className={cn("space-y-1 border-t border-line py-3", className)} {...props}>
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="font-serif text-3xl font-semibold leading-tight tabular-nums text-ink">{value}</p>
      {detail && <p className="text-sm text-ink-muted">{detail}</p>}
    </div>
  );
}
