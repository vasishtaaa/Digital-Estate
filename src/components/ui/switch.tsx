"use client";

import type { ComponentProps } from "react";
import * as Radix from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: ComponentProps<typeof Radix.Root>) {
  return (
    <Radix.Root
      className={cn("group inline-flex min-h-11 items-center rounded-lg px-1 disabled:cursor-not-allowed disabled:opacity-55", className)}
      {...props}
    >
      <span className="flex h-6 w-11 items-center rounded-full border border-line-strong bg-surface-muted p-0.5 group-data-[state=checked]:border-accent group-data-[state=checked]:bg-accent">
        <Radix.Thumb className="size-4 rounded-full bg-ink-muted motion-safe:transition-transform data-[state=checked]:translate-x-4.5 data-[state=checked]:bg-on-accent" />
      </span>
    </Radix.Root>
  );
}
