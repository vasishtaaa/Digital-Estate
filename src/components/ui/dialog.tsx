"use client";

import type { ComponentProps, ReactNode } from "react";
import * as Radix from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "./icon-button";

export const Dialog = Radix.Root;
export const DialogTrigger = Radix.Trigger;
export const DialogClose = Radix.Close;
export const DialogTitle = Radix.Title;
export const DialogDescription = Radix.Description;

type DialogContentProps = ComponentProps<typeof Radix.Content> & {
  heading: ReactNode;
  description?: ReactNode;
  showClose?: boolean;
};

export function DialogContent({ heading, description, showClose = true, className, children, ...props }: DialogContentProps) {
  return (
    <Radix.Portal>
      <Radix.Overlay className="de-backdrop fixed inset-0 z-[70] bg-ink/50 dark:bg-bg/75" />
      <Radix.Content
        {...(description == null ? { "aria-describedby": undefined } : {})}
        {...props}
        className={cn("de-dialog fixed left-1/2 top-1/2 z-[71] grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-auto rounded-(--radius-dialog) border border-line bg-surface-raised p-6 text-ink shadow-(--shadow-2)", className)}
      >
        <div className={cn("space-y-1", showClose && "pr-8")}>
          <Radix.Title className="font-editorial text-3xl font-medium">{heading}</Radix.Title>
          {description != null && <Radix.Description className="text-sm text-ink-muted">{description}</Radix.Description>}
        </div>
        {showClose && (
          <Radix.Close asChild>
            <IconButton className="absolute right-2 top-2" type="button" aria-label="Close dialog">
              <X aria-hidden className="size-4" />
            </IconButton>
          </Radix.Close>
        )}
        {children}
      </Radix.Content>
    </Radix.Portal>
  );
}
