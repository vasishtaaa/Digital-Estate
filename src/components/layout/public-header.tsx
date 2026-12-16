"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { Menu, Moon, Sun, X } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { useTheme } from "@/components/providers/theme-provider";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { AccessibilityControls } from "@/components/ui/accessibility-controls";
import type { MessageKey } from "@/i18n/messages";


const NAV_LINKS = [
  { href: "/about", label: "aboutLink" },
  { href: "/how-it-works", label: "howItWorksLink" },
  { href: "/security", label: "securityPrivacyLink" },

] as const satisfies ReadonlyArray<{ href: string; label: MessageKey }>;

export function PublicHeader() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useAccessibility();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <header
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          menuButton.current?.focus();
        }
      }}
      className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]">
      <div className="mx-auto flex h-[74px] max-w-6xl items-center justify-between px-4 sm:px-6 lg:h-16">
        <Link href="/" aria-label="DigitalEstate home">
          <DigitalEstateLogo size={40} className="max-[350px]:[&>span]:hidden" />
        </Link>

        <nav className="hidden xl:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
            >
              {t(item.label)}
            </Link>
          ))}
        </nav>

        <div className="hidden xl:flex items-center gap-2.5">
          <AccessibilityControls className="mr-2" />
          <button
            type="button"
            onClick={toggleTheme}
            className="h-12 w-12 rounded-2xl border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent)]"
            aria-label={t("switchColorMode")}
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link href="/login" className="inline-flex px-4 min-h-11 items-center justify-center rounded-lg border border-[var(--border)] text-sm font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]">{t("signIn")}</Link>
          <Link href="/register" className="bg-[var(--accent)] text-[#0B0B0C] inline-flex px-4 min-h-11 items-center justify-center rounded-lg text-sm font-bold hover:bg-[var(--text-primary)] hover:text-[var(--bg)]">{t("createEstateButton")}</Link>
        </div>

        <div className="flex xl:hidden items-center gap-2">
          <Link href="/login" className="inline-flex min-h-12 items-center rounded-xl border border-[var(--border)] px-3.5 text-base font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]">{t("signIn")}</Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-12 w-12 rounded-2xl border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent)]"
            aria-label={t("switchColorMode")}
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="h-12 w-12 rounded-xl border border-[var(--border)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            ref={menuButton}
            aria-controls="public-menu"
            aria-expanded={open}
            aria-label={t("toggleNavigationMenu")}
          >
            <span className="relative size-4" aria-hidden>
              <Menu className={`absolute inset-0 size-4 motion-safe:transition-all ${open ? "rotate-90 opacity-0" : ""}`} />
              <X className={`absolute inset-0 size-4 motion-safe:transition-all ${open ? "" : "-rotate-90 opacity-0"}`} />
            </span>
          </button>
        </div>
      </div>

      <nav
        id="public-menu"
        aria-label={t("navigation")}
        aria-hidden={!open}
        inert={!open}
        className={`grid xl:hidden motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-250 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <div className="max-h-[calc(100dvh-4rem)] overflow-auto border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <AccessibilityControls className="border-b border-[var(--border)] pb-3" />
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center min-h-11 text-sm text-[var(--text-primary)] hover:text-[var(--accent-text)]"
              >
                {t(item.label)}
              </Link>
            ))}
            <div className="pt-2 flex gap-2 border-t border-[var(--border)]">
              <Link href="/register" onClick={() => setOpen(false)} className="flex-1 rounded-lg bg-[var(--accent)] text-[#0B0B0C] py-3 text-center font-bold">{t("createEstateButton")}</Link>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
