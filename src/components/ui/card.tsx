import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export type CardProps = ComponentPropsWithRef<"div"> & {
  material?: "paper" | "priority" | "raised" | "glass";
};

const surfaces = {
  paper: "bg-surface",
  raised: "bg-surface-raised shadow-(--shadow-2)",
  priority: "de-priority",
  glass: "de-glass",
};

export function Card({ className, material = "paper", ...props }: CardProps) {
  return <div className={cn("de-card min-w-0 rounded-(--radius-card) border border-line p-(--space-panel)", surfaces[material], className)} {...props} />;
}
