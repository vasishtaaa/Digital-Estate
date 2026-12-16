"use client";

import React from "react";
import Link from "next/link";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { useAccessibility } from "@/components/providers/accessibility-provider";

export function PublicFooter() {
  const { t } = useAccessibility();
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <DigitalEstateLogo />
            <p className="text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
              {t("privateArchiveFooter")}
            </p>
            <p className="text-xs text-[var(--text-secondary)] max-w-md">
              {t("legalNoticeFooter")}
            </p>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-medium text-[var(--text-primary)]">{t("platform")}</p>
            <ul className="space-y-2 text-[var(--text-secondary)]">
              <li>
                <Link href="/about" className="hover:text-[var(--text-primary)]">
                  {t("aboutDigitalEstate")}
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-[var(--text-primary)]">
                  {t("howItWorksLink")}
                </Link>
              </li>
              <li>
                <Link href="/security" className="hover:text-[var(--text-primary)]">
                  {t("securityPrivacyLink")}
                </Link>
              </li>
              
            </ul>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-medium text-[var(--text-primary)]">{t("portals")}</p>
            <ul className="space-y-2 text-[var(--text-secondary)]">
              <li>
                <Link href="/dashboard" className="hover:text-[var(--text-primary)]">
                  {t("ownerVault")}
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
                <Link href="/admin-login" className="hover:text-[var(--text-primary)]">
                  {t("administratorSignIn")}
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
