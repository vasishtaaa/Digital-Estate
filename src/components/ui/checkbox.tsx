import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function Checkbox({ className, ...props }: Omit<ComponentPropsWithRef<"input">, "type">) {
  return <input {...props} type="checkbox" className={cn("size-6 shrink-0 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-55", className)} />;
}
