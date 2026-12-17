import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: ComponentPropsWithRef<"textarea">) {
  return <textarea className={cn("de-control de-field", className)} {...props} />;
}
