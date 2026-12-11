"use client";

import { ChevronDown } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { parseTheme, THEMES } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function ThemeControl({ className, label = "Color mode" }: { className?: string; label?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <label className={cn("relative inline-flex min-w-0 items-center", className)}>
      <span className="sr-only">{label}</span>
      <select
        value={theme}
        onChange={(event) => setTheme(parseTheme(event.currentTarget.value))}
        className="min-h-11 w-full appearance-none rounded-lg border border-line-strong bg-surface py-2 pl-2 pr-6 text-xs font-medium capitalize text-ink"
      >
        {THEMES.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-1.5 size-3.5 text-ink-muted" />
    </label>
  );
}
