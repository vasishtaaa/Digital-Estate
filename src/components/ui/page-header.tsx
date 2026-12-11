import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = ComponentPropsWithRef<"header"> & {
  heading: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  meta?: ReactNode;
};

export function PageHeader({ heading, description, action, meta, className, ...props }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5", className)} {...props}>
      <div className="min-w-0 space-y-2">
        {meta && <div className="text-sm text-ink-muted">{meta}</div>}
        <h1 className="break-words font-serif text-3xl leading-tight sm:text-4xl">{heading}</h1>
        {description && <p className="max-w-[68ch] text-ink-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
