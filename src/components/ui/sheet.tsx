"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "./dialog";

export const Sheet = Dialog;
export const SheetClose = DialogClose;
export const SheetTrigger = DialogTrigger;

export function SheetContent({ side = "right", className, ...props }: ComponentProps<typeof DialogContent> & { side?: "left" | "right" | "bottom" }) {
  const position = side === "bottom"
    ? "inset-x-0 bottom-0 top-auto w-full max-w-none translate-y-0 rounded-b-none"
    : cn("inset-y-0 top-0 max-h-dvh w-[min(90vw,26rem)] translate-y-0 rounded-none", side === "left" ? "left-0" : "left-auto right-0");

  return <DialogContent data-sheet={side} {...props} className={cn("content-start translate-x-0", position, className)} />;
}
