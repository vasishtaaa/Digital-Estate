import type { ComponentPropsWithRef } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium motion-safe:transition-colors disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-on-accent hover:bg-accent-hover",
        secondary: "border border-line-strong bg-surface text-ink hover:bg-surface-muted",
        ghost: "text-ink-muted hover:bg-surface-muted hover:text-ink",
        danger: "border border-danger bg-danger-soft text-danger",
        outline: "border border-accent bg-accent-soft text-accent hover:bg-surface-muted",
        link: "text-accent underline underline-offset-4 hover:text-accent-hover",
      },
      size: {
        sm: "px-3 py-1.5 text-xs sm:min-h-8",
        md: "px-4 py-2 sm:min-h-9",
        lg: "px-5 py-2.5 sm:min-h-11",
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
