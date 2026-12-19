"use client";

import { useAccessibility } from "@/components/providers/accessibility-provider";
import type { Language } from "@/i18n/messages";
import { SlidersHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { cn } from "@/lib/utils";

export function AccessibilityControls({ className }: { className?: string }) {
  const { language, setLanguage, easyMode, setEasyMode, t } = useAccessibility();

  return (
    <div className={cn("flex flex-wrap items-center gap-3 text-xs", className)}>
      <label className="flex items-center gap-2">
        <span className="font-medium">{t("language")}</span>
        <select
          aria-label={t("language")}
          className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-primary)]"
          value={language}
          onChange={(event) => setLanguage(event.target.value as Language)}
        >
          <option value="en">English</option>
          <option value="te">తెలుగు</option>
          <option value="hi">हिन्दी</option>
        </select>
      </label>
      <label
        className="flex min-h-11 cursor-pointer items-center gap-2"
        title={t("easyModeDescription")}
      >
        <input
          type="checkbox"
          checked={easyMode}
          onChange={(event) => setEasyMode(event.target.checked)}
          className="size-5 accent-[var(--accent)]"
        />
        <span className="font-medium">{t("easyMode")}</span>
      </label>
    </div>
  );
}

export function AccessibilityMenu({ className }: { className?: string }) {
  return (
    <Popover>
      <PopoverTrigger aria-label="Language and easy mode" title="Language and easy mode"
        className={cn("grid size-11 place-items-center rounded-full border border-line text-ink-muted hover:bg-accent-soft hover:text-accent data-[state=open]:text-accent", className)}>
        <SlidersHorizontal size={18} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Language and easy mode">
        <AccessibilityControls className="flex-col items-stretch gap-1 text-sm [&>label]:justify-between [&>label:last-child]:flex-row-reverse" />
      </PopoverContent>
    </Popover>
  );
}
