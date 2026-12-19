"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils";

export function ThemeControl({ className }: { className?: string }) {
  const { setTheme } = useTheme();

  return (
    <button
      type="button"
      className={cn("de-glass de-lens inline-grid size-11 shrink-0 place-items-center rounded-full border text-ink hover:border-accent! motion-safe:transition-[color,border-color,transform] motion-safe:duration-[var(--dur-2)] motion-safe:active:scale-[.98]", className)}
      onClick={(event) => {
        const explicit = document.documentElement.dataset.theme;
        const dark = explicit === "dark" || (!explicit && matchMedia("(prefers-color-scheme: dark)").matches);
        setTheme(dark ? "light" : "dark", event.currentTarget.getBoundingClientRect());
      }}
    >
      <Moon className="size-[18px] dark:hidden" aria-hidden />
      <Sun className="hidden size-[18px] dark:block" aria-hidden />
      <span className="sr-only dark:hidden">Switch to dark mode</span>
      <span className="hidden dark:sr-only dark:block">Switch to light mode</span>
    </button>
  );
}
