import type { ComponentPropsWithRef } from "react";
import { Clock, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { cn } from "@/lib/utils";

const states = {
  sealed: { label: "Sealed", icon: LockKeyhole, color: "border-accent bg-accent-soft text-accent" },
  pending: { label: "Pending", icon: Clock, color: "border-brass bg-brass-soft text-brass" },
  unsealed: { label: "Unsealed", icon: LockKeyholeOpen, color: "border-info bg-info-soft text-info" },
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
      className={cn("inline-flex size-12 shrink-0 flex-col items-center justify-center rounded-full border-[3px] border-double font-serif font-semibold leading-none", color, className)}
    >
      <span aria-hidden>DE</span>
      <Icon aria-hidden className="mt-0.5 size-3" />
    </span>
  );
}
