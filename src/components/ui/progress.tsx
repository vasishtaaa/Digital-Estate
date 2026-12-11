import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

type ProgressProps = ComponentPropsWithRef<"progress"> & { "aria-label": string };

export function Progress({ className, ...props }: ProgressProps) {
  return (
    <progress
      {...props}
      className={cn("block h-2 w-full appearance-none overflow-hidden rounded-full bg-surface-muted text-accent [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-surface-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-accent", className)}
    />
  );
}
