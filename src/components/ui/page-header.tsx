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
    <header className={cn("flex flex-wrap items-start justify-between gap-4 pb-2", className)} {...props}>
      <div className="min-w-0 space-y-2">
        {meta && <div className="text-sm text-ink-muted">{meta}</div>}
        <h1 className="break-words font-editorial text-(length:--type-h1)">{heading}</h1>
        {description && <p className="max-w-[68ch] text-ink-muted">{description}</p>}
      </div>
      {action && <div className="max-w-full">{action}</div>}
    </header>
  );
}
