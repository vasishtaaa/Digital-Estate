import type { ComponentPropsWithRef, ReactNode } from "react";
import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

type StepperProps = ComponentPropsWithRef<"ol"> & {
  steps: readonly { id: string; label: ReactNode }[];
  current: number;
};

export function Stepper({ steps, current, className, ...props }: StepperProps) {
  return (
    <ol className={cn("grid gap-2 sm:flex sm:flex-wrap", className)} {...props}>
      {steps.map(({ id, label }, index) => (
        <li key={id} aria-current={index === current ? "step" : undefined} className="flex min-w-0 flex-1 items-center gap-2 border-t border-line py-2 text-sm">
          <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", index <= current ? "bg-accent-soft text-accent" : "bg-surface-muted text-ink-muted")} aria-hidden>
            {index < current ? <Check className="size-4" /> : <Circle className={cn("size-3", index === current && "fill-current")} />}
          </span>
          <span className={cn(index === current ? "font-semibold text-ink" : "text-ink-muted")}>
            {label}<span className="sr-only"> · {index < current ? "Completed" : index === current ? "Current" : "Upcoming"}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
