import type { ComponentPropsWithRef } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "de-control inline-flex cursor-pointer items-center justify-center gap-2 text-sm font-semibold",
  {
    variants: {
      variant: {
        primary: "de-filled bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed",
        secondary: "de-raised border border-line-strong bg-surface text-ink hover:bg-surface-muted",
        ghost: "text-ink-muted hover:bg-surface-muted hover:text-ink",
        danger: "border border-danger bg-danger-soft text-danger focus-visible:outline-danger",
        outline: "de-outline border border-accent bg-accent-soft text-accent hover:bg-accent hover:text-on-accent",
        link: "text-accent underline underline-offset-4 hover:text-accent-hover",
      },
      size: {
        sm: "px-3 py-2 text-sm",
        md: "px-4 py-2",
        lg: "min-h-12 px-5 py-3 text-base",
        icon: "size-11 shrink-0 p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  }
);

type ButtonSize = VariantProps<typeof buttonVariants>["size"];
export type ButtonProps = Omit<ComponentPropsWithRef<"button">, "size"> &
  Omit<VariantProps<typeof buttonVariants>, "size"> &
  { loading?: boolean } &
  ({ size: "icon"; "aria-label": string } | { size?: Exclude<ButtonSize, "icon"> });

export function Button({ children, className, disabled, loading, size, variant, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={cn(buttonVariants({ size, variant }), className)}
      disabled={disabled || loading}
      aria-busy={loading || props["aria-busy"]}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />}
      {children}
    </button>
  );
}
