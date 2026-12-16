import type { ComponentPropsWithRef, ReactNode } from "react";
import { Archive } from "lucide-react";
import { cn } from "@/lib/utils";

type EmptyStateProps = Omit<ComponentPropsWithRef<"div">, "title"> & {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
};

export function EmptyState({ icon = <Archive aria-hidden className="size-5" />, title, description, action, className, ...props }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-xl border border-line bg-surface p-6 text-center sm:p-10", className)} {...props}>
      <div className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent" aria-hidden>{icon}</div>
      <div className="max-w-md">
        <h3 className="text-base font-medium text-ink">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
