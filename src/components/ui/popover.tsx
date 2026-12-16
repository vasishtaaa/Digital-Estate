"use client";

import type { ComponentProps } from "react";
import * as Radix from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";

export const Popover = Radix.Root;
export const PopoverTrigger = Radix.Trigger;
export const PopoverAnchor = Radix.Anchor;
export const PopoverClose = Radix.Close;

export function PopoverContent({ className, sideOffset = 8, ...props }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content
        {...props}
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn("z-[75] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-line bg-surface-raised p-3 text-ink shadow-(--shadow-2)", className)}
      />
    </Radix.Portal>
  );
}
