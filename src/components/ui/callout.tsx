import type { ComponentPropsWithRef, ReactNode } from "react";
import { BadgeCheck, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  info: { icon: Info, styles: "border-info bg-info-soft [&>svg]:text-info" },
  success: { icon: BadgeCheck, styles: "border-accent bg-accent-soft [&>svg]:text-accent" },
  warning: { icon: TriangleAlert, styles: "border-brass bg-brass-soft [&>svg]:text-brass" },
  danger: { icon: CircleAlert, styles: "border-danger bg-danger-soft [&>svg]:text-danger" },
};

type CalloutProps = ComponentPropsWithRef<"div"> & {
  heading?: ReactNode;
  tone?: keyof typeof tones;
};

export function Callout({ heading, tone = "info", children, className, ...props }: CalloutProps) {
  const { icon: Icon, styles } = tones[tone];
  return (
    <div className={cn("flex gap-3 rounded-lg border-l-2 p-3 text-sm text-ink", styles, className)} {...props}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 space-y-1">
        {heading && <p className="font-semibold">{heading}</p>}
        {children}
      </div>
    </div>
  );
}
