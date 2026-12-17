import React from "react";
import Link from "next/link";
import { DigitalEstateLogo } from "@/components/brand/logo";

export function PublicFooter({ fullWidth = false }: { fullWidth?: boolean }) {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)]">
      <div className={fullWidth ? "px-[clamp(1rem,4vw,4rem)] py-12" : "mx-auto max-w-6xl px-4 sm:px-6 py-12"}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <DigitalEstateLogo />
            <p className="text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
              A private archive for family records and instructions.
            </p>
            <p className="max-w-md text-xs text-ink-muted">
              Legal ownership and inheritance follow your estate documents.
            </p>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-medium text-[var(--text-primary)]">Platform</p>
            <ul className="space-y-2 text-[var(--text-secondary)]">
              <li>
                <Link href="/about" className="hover:text-[var(--text-primary)]">
                  About DigitalEstate
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-[var(--text-primary)]">
                  How It Works
                </Link>
              </li>
              <li>
                <Link href="/security" className="hover:text-[var(--text-primary)]">
                  Security &amp; Privacy
                </Link>
              </li>
              
            </ul>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-medium text-[var(--text-primary)]">Portals</p>
            <ul className="space-y-2 text-[var(--text-secondary)]">
              <li>
                <Link href="/dashboard" className="hover:text-[var(--text-primary)]">
                  Owner Vault
                </Link>
              </li>
              <li>
                <Link href="/beneficiary" className="hover:text-[var(--text-primary)]">
                  Beneficiary Portal
                </Link>
              </li>
              <li>
                <Link href="/verifier" className="hover:text-[var(--text-primary)]">
                  Trusted Verifier Console
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-[var(--text-primary)]">
                  System Administration
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
