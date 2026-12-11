"use client";

import type { ComponentProps } from "react";
import * as Radix from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const DropdownMenu = Radix.Root;
export const DropdownMenuTrigger = Radix.Trigger;
export const DropdownMenuGroup = Radix.Group;
export const DropdownMenuRadioGroup = Radix.RadioGroup;

const row = "relative flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-2.5 text-sm data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-2 data-[highlighted]:outline-focus data-[highlighted]:bg-accent-soft data-[highlighted]:text-accent data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55 sm:min-h-9";

export function DropdownMenuContent({ className, sideOffset = 8, ...props }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content {...props} sideOffset={sideOffset} collisionPadding={12}
        className={cn("z-[75] min-w-44 rounded-xl border border-line bg-surface-raised p-1.5 text-ink shadow-(--shadow-2)", className)}
      />
    </Radix.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof Radix.Item>) {
  return <Radix.Item className={cn(row, className)} {...props} />;
}

export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof Radix.RadioItem>) {
  return (
    <Radix.RadioItem className={cn(row, "pl-8", className)} {...props}>
      <Radix.ItemIndicator className="absolute left-2.5"><Check aria-hidden className="size-4" /></Radix.ItemIndicator>
      {children}
    </Radix.RadioItem>
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Radix.Label>) {
  return <Radix.Label className={cn("px-2.5 py-1.5 text-xs font-semibold text-ink-muted", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Radix.Separator>) {
  return <Radix.Separator className={cn("my-1 h-px bg-line", className)} {...props} />;
}
