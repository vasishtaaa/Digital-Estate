import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-on-accent hover:bg-accent-hover",
        secondary:
          "border border-line-strong bg-surface text-ink hover:bg-surface-muted",
        ghost:
          "text-ink-muted hover:text-ink hover:bg-surface-muted",
        danger:
          "border border-danger bg-danger-soft text-danger hover:border-current",
        outline:
          "border border-accent bg-accent-soft text-accent hover:bg-surface-muted",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("rounded-xl border border-line bg-surface p-5", className)}>{children}</div>;
}

export function Badge({
  children,
  tone = "zinc",
  className,
}: {
  children: React.ReactNode;
  tone?: "emerald" | "amber" | "rose" | "sky" | "zinc";
  className?: string;
}) {
  const styles: Record<string, string> = {
    emerald: "bg-accent-soft text-accent border-transparent",
    amber: "bg-brass-soft text-brass border-transparent",
    rose: "bg-danger-soft text-danger border-transparent",
    sky: "bg-info-soft text-info border-transparent",
    zinc: "bg-surface-muted text-ink-muted border-line",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        styles[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border border-line-strong bg-surface-muted px-3 py-2 text-sm text-ink placeholder:text-ink-muted",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-line-strong bg-surface-muted px-3 py-2 text-sm text-ink placeholder:text-ink-muted",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-lg border border-line-strong bg-surface-muted px-3 py-2 text-sm text-ink",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function FieldLabel({
  children,
  htmlFor,
}: {
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
    >
      {children}
    </label>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "motion-safe:animate-pulse rounded-lg border border-line bg-surface-muted",
        className
      )}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-11 h-11 rounded-full bg-accent-soft flex items-center justify-center text-accent">
        {icon}
      </div>
      <div className="max-w-md">
        <h3 className="text-base font-medium text-[var(--text-primary)]">{title}</h3>
        <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
          {description}
        </p>
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
