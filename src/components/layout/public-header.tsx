"use client";

import React, { useState } from "react";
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
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="DigitalEstate home">
          <DigitalEstateLogo />
        </Link>

        <nav className="hidden md:flex items-center gap-7">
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

        <div className="hidden md:flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-lg border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-zinc-500/10"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link href="/login" className="inline-flex px-4 min-h-11 items-center justify-center rounded text-sm font-semibold">Sign in</Link>
          <Link href="/register" className="bg-[var(--text-primary)] text-[var(--bg)] inline-flex px-4 min-h-11 items-center justify-center rounded text-sm font-semibold">Create Estate</Link>
        </div>

        <div className="flex md:hidden items-center gap-2">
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
            aria-expanded={open}
            aria-label="Toggle navigation menu"
          >
            {open ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 space-y-3">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block py-1.5 text-sm text-[var(--text-primary)]"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 flex gap-2 border-t border-[var(--border)]">
            <Link href="/login" onClick={() => setOpen(false)} className="flex-1 py-3 text-center font-semibold">Sign in</Link>
            <Link href="/register" onClick={() => setOpen(false)} className="flex-1 py-3 text-center font-semibold">Create Estate</Link>
          </div>
        </div>
      )}
    </header>
  );
}
