"use client";

import type { ComponentProps } from "react";
import * as Radix from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

export const TooltipProvider = Radix.Provider;
export const Tooltip = Radix.Root;
export const TooltipTrigger = Radix.Trigger;

export function TooltipContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content {...props} sideOffset={sideOffset} collisionPadding={8}
        className={cn("z-[80] max-w-64 rounded-lg bg-ink px-2.5 py-1.5 text-xs text-bg shadow-(--shadow-1)", className)}
      />
    </Radix.Portal>
  );
}
