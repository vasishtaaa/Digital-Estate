"use client";

import { useAccessibility } from "@/components/providers/accessibility-provider";
import type { Language } from "@/i18n/messages";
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
