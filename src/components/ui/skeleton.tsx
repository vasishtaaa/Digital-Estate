import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

import { cva, type VariantProps } from "class-variance-authority";

const shapes = cva("rounded-lg border border-line bg-surface-muted motion-safe:animate-pulse", {
  variants: { shape: { block: "", line: "h-4", circle: "size-10 rounded-full" } },
  defaultVariants: { shape: "block" },
});

export function Skeleton({ className, shape, ...props }: ComponentPropsWithRef<"div"> & VariantProps<typeof shapes>) {
  return <div {...props} aria-hidden className={cn(shapes({ shape }), className)} />;
}
