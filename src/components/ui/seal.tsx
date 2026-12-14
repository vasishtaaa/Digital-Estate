import type { ComponentPropsWithRef } from "react";
import { ShieldCheck, ShieldEllipsis, ShieldOff } from "lucide-react";
import { cn } from "@/lib/utils";

const states = {
  sealed: { label: "Sealed", icon: ShieldCheck, color: "border-accent/45 bg-accent-soft text-accent" },
  pending: { label: "Pending", icon: ShieldEllipsis, color: "border-brass/45 bg-brass-soft text-brass" },
  unsealed: { label: "Unsealed", icon: ShieldOff, color: "border-info/45 bg-info-soft text-info" },
};

type SealProps = ComponentPropsWithRef<"span"> & { state: keyof typeof states; decorative?: boolean };

export function Seal({ state, decorative, className, ...props }: SealProps) {
  const { label, icon: Icon, color } = states[state];
  return (
    <span
      {...props}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      className={cn("inline-grid size-12 shrink-0 place-items-center rounded-[28%] border [&>svg]:size-[55%]", color, className)}
    >
      <Icon aria-hidden />
    </span>
  );
}
