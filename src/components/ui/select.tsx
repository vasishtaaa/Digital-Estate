"use client";

import type { ComponentProps } from "react";
import * as Radix from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export const Select = Radix.Root;
export const SelectValue = Radix.Value;

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof Radix.Trigger>) {
  return (
    <Radix.Trigger className={cn("inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface-muted px-3 text-left text-sm text-ink data-[placeholder]:text-ink-muted disabled:cursor-not-allowed disabled:opacity-55", className)} {...props}>
      {children}
      <Radix.Icon asChild><ChevronDown aria-hidden className="size-4 shrink-0 text-ink-muted" /></Radix.Icon>
    </Radix.Trigger>
  );
}

export function SelectContent({ className, children, ...props }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content position="popper" sideOffset={6} collisionPadding={12}
        className={cn("z-[75] max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] rounded-xl border border-line bg-surface-raised text-ink shadow-(--shadow-2)", className)} {...props}
      >
        <Radix.ScrollUpButton className="grid place-items-center"><ChevronUp aria-hidden className="size-4" /></Radix.ScrollUpButton>
        <Radix.Viewport className="p-1.5">{children}</Radix.Viewport>
        <Radix.ScrollDownButton className="grid place-items-center"><ChevronDown aria-hidden className="size-4" /></Radix.ScrollDownButton>
      </Radix.Content>
    </Radix.Portal>
  );
}

export function SelectItem({ className, children, ...props }: ComponentProps<typeof Radix.Item>) {
  return (
    <Radix.Item className={cn("relative flex min-h-11 cursor-pointer items-center rounded-md px-3 pl-8 text-sm data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-2 data-[highlighted]:outline-focus data-[highlighted]:bg-accent-soft data-[highlighted]:text-accent data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55", className)} {...props}>
      <Radix.ItemIndicator className="absolute left-2.5"><Check aria-hidden className="size-4" /></Radix.ItemIndicator>
      <Radix.ItemText>{children}</Radix.ItemText>
    </Radix.Item>
  );
}
