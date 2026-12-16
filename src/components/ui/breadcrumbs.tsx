import type { ComponentPropsWithRef } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type BreadcrumbsProps = ComponentPropsWithRef<"nav"> & { items: readonly { label: string; href?: string }[] };

export function Breadcrumbs({ items, className, ...props }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0 text-sm text-ink-muted", className)} {...props}>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {items.map(({ label, href }, index) =>
          <li className="flex min-w-0 items-center gap-1.5" key={index}>
            {index > 0 && <ChevronRight aria-hidden className="size-3 shrink-0" />}
            {index === items.length - 1
              ? <span aria-current="page" className="font-medium text-ink">{label}</span>
              : href && <Link className="hover:text-ink hover:underline" href={href}>{label}</Link>}
          </li>
        )}
      </ol>
    </nav>
  );
}
