"use client";

import { AccessibilityControls, AccessibilityMenu } from "@/components/ui/accessibility-controls";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import React, { useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { DigitalEstateLogo, DigitalEstateName } from "@/components/brand/logo";
import { ThemeControl } from "@/components/layout/theme-control";


const NAV_LINKS = [
  { href: "/about", label: "aboutLink" },
  { href: "/how-it-works", label: "howItWorksLink" },
  { href: "/security", label: "securityPrivacyLink" },

] as const;

export function PublicHeader({ showSkip = true, fullWidth = false, className = "" }: { showSkip?: boolean; fullWidth?: boolean; className?: string }) {
  const { t } = useAccessibility();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
    {showSkip && <a href="#main" className="sr-only z-[80] focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:rounded-lg focus:bg-surface focus:p-3">Skip to content</a>}
    <header
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          menuButton.current?.focus();
        }
      }}
      data-de-island="true"
      className={`de-glass de-island de-public-bar sticky z-40 ${className}`}>
      <div className={`flex min-h-[3.625rem] items-center justify-between pl-3 pr-2 sm:pl-6 sm:pr-2 ${fullWidth ? "" : "mx-auto max-w-[84rem]"}`}>
        <Link href="/" className="inline-flex shrink-0 items-center whitespace-nowrap">
          <DigitalEstateLogo anchor className="hidden sm:inline-flex" />
          <span className="de-island-name inline-flex sm:hidden">
            <DigitalEstateLogo anchor size={24} showWordmark={false} />
            <span data-de-logo-wordmark="true"><DigitalEstateName /></span>
          </span>
        </Link>

        <nav className="hidden xl:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm text-ink-muted hover:text-ink motion-safe:transition-colors motion-safe:duration-[var(--dur-1)]"
            >
              {t(item.label)}
            </Link>
          ))}
        </nav>

        <div className="hidden xl:flex items-center gap-2.5">
          <AccessibilityMenu />
          <ThemeControl />
          <Link href="/login" className="inline-flex px-4 min-h-11 items-center justify-center rounded border border-[var(--border)] hover:bg-[var(--surface-muted)] text-sm font-semibold">{t("signIn")}</Link>
          <Link href="/register" className="de-filled inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-hover motion-safe:transition-colors motion-safe:duration-[var(--dur-1)]">{t("createYourVault")}</Link>
        </div>

        <div className="flex xl:hidden items-center gap-0.5 sm:gap-1.5">
          <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-[var(--border)] px-3 text-sm font-semibold hover:bg-[var(--surface-muted)]">{t("signIn")}</Link>
          <ThemeControl />
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="size-11 rounded-full border border-[var(--border)] flex items-center justify-center text-[var(--text-primary)]"
            ref={menuButton}
            aria-controls="public-menu"
            aria-expanded={open}
            aria-label="Toggle navigation menu"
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
        aria-label="Mobile navigation"
        aria-hidden={!open}
        inert={!open}
        className={`grid xl:hidden motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-250 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <div className="max-h-[calc(100dvh-4.25rem)] overflow-auto border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <AccessibilityControls />
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center min-h-11 text-sm text-[var(--text-primary)]"
              >
                {t(item.label)}
              </Link>
            ))}
            <div className="pt-2 flex gap-2 border-t border-[var(--border)]">
              <Link href="/register" onClick={() => setOpen(false)} className="flex-1 rounded-lg bg-accent py-3 text-center font-semibold text-on-accent hover:bg-accent-hover">{t("createYourVault")}</Link>
            </div>
          </div>
        </div>
      </nav>
    </header>
    </>
  );
}
