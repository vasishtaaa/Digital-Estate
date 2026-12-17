"use client";

import type { ComponentProps } from "react";
import * as Radix from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

export const Tabs = Radix.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof Radix.List>) {
  return <Radix.List className={cn("flex flex-wrap gap-1 border-b border-line", className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof Radix.Trigger>) {
  return <Radix.Trigger className={cn("min-h-11 rounded-t-md border-b-2 border-transparent px-3 text-sm text-ink-muted hover:bg-surface-muted hover:text-ink motion-safe:transition-colors data-[state=active]:border-accent data-[state=active]:font-semibold data-[state=active]:text-ink disabled:cursor-not-allowed disabled:opacity-55", className)} {...props} />;
}

export function TabsContent({ className, ...props }: ComponentProps<typeof Radix.Content>) {
  return <Radix.Content className={cn("pt-4", className)} {...props} />;
}
