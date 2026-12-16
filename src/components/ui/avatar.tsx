import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

const colors = ["bg-accent-soft text-accent", "bg-brass-soft text-brass", "bg-info-soft text-info", "bg-surface-muted text-ink-muted"];
type AvatarProps = ComponentPropsWithRef<"span"> & { name: string; decorative?: boolean };

export function Avatar({ name, decorative, className, ...props }: AvatarProps) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : undefined]
    .filter((word): word is string => Boolean(word))
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
  const color = Array.from(name).reduce((total, letter) => (total + (letter.codePointAt(0) ?? 0)) % colors.length, 0);

  return (
    <span
      {...props}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : name}
      className={cn("inline-grid size-9 shrink-0 place-items-center rounded-full border-2 border-surface text-xs font-semibold", colors[color], className)}
    >
      {initials || "?"}
    </span>
  );
}
