import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Timeline({ className, ...props }: ComponentPropsWithRef<"ol">) {
  return <ol className={cn("ml-2 border-l border-line pl-5", className)} {...props} />;
}

export function TimelineItem({ marker, children, className, ...props }: ComponentPropsWithRef<"li"> & { marker?: ReactNode }) {
  return (
    <li className={cn("relative pb-4 last:pb-0", className)} {...props}>
      <span aria-hidden className="absolute -left-[1.8rem] top-0.5 grid size-4 place-items-center rounded-full border border-line-strong bg-surface text-accent">
        {marker ?? <span className="size-1.5 rounded-full bg-current" />}
      </span>
      {children}
    </li>
  );
}
