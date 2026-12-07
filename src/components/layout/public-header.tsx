"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { Menu, Moon, Sun, X } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { useTheme } from "@/components/providers/theme-provider";


const NAV_LINKS = [
  { href: "/about", label: "About" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/security", label: "Security & Privacy" },

];

export function PublicHeader() {
  const { theme, toggleTheme } = useTheme();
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
      className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="DigitalEstate home">
          <DigitalEstateLogo className="max-[360px]:[&>span]:hidden" />
        </Link>

        <nav className="hidden lg:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-lg border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-zinc-500/10"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link href="/login" className="inline-flex px-4 min-h-11 items-center justify-center rounded border border-[var(--border)] hover:bg-[var(--surface-muted)] text-sm font-semibold">Sign in</Link>
          <Link href="/register" className="bg-[var(--text-primary)] text-[var(--bg)] inline-flex px-4 min-h-11 items-center justify-center rounded text-sm font-semibold">Create Estate</Link>
        </div>

        <div className="flex lg:hidden items-center gap-1.5">
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] px-3 text-sm font-semibold hover:bg-[var(--surface-muted)]">Sign in</Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-lg border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)]"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="h-9 w-9 rounded-lg border border-[var(--border)] flex items-center justify-center text-[var(--text-primary)]"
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
        className={`grid lg:hidden motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-250 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <div className="max-h-[calc(100dvh-4rem)] overflow-auto border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center min-h-11 text-sm text-[var(--text-primary)]"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 flex gap-2 border-t border-[var(--border)]">
              <Link href="/register" onClick={() => setOpen(false)} className="flex-1 rounded-lg bg-[var(--text-primary)] text-[var(--bg)] py-3 text-center font-semibold">Create Estate</Link>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
