import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function Section({ className, ...props }: ComponentPropsWithRef<"section">) {
  return <section className={cn("space-y-4 border-t border-line py-6", className)} {...props} />;
}
