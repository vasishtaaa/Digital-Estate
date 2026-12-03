import React from "react";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { Button } from "@/components/ui/primitives";

export const metadata = { title: "About DigitalEstate" };

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main className="flex-1 mx-auto max-w-4xl px-4 sm:px-6 py-16 space-y-10">
        <div className="space-y-4 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-500">
            About DigitalEstate
          </p>
          <h1 className="font-editorial text-4xl tracking-tight">
            Structured family continuity without premature vault exposure
          </h1>
          <p className="text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            When an individual passes away unexpectedly or becomes medically
            incapacitated, families often struggle to locate insurance policies, property
            deeds, loan statements, and recovery contacts. Ordinary cloud storage drives
            either share everything continuously or lock dependents out altogether.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-2">
            <h2 className="text-base font-semibold">Operational Role</h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              DigitalEstate catalogs essential asset references across 11 categories,
              encrypts attached documents with AES-256-GCM, links beneficiaries with
              per-asset rules, and coordinates multi-person emergency verification.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="text-base font-semibold">Legal &amp; Credential Scope</h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              DigitalEstate supports authorized information handoff and organizational
              readiness. It does not replace a legally binding will or automatically
              transfer property title or financial custody, and it warns against storing
              raw banking passwords, PINs, OTPs, or cryptocurrency seed phrases.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-[var(--border)]">
          <Link href="/how-it-works">
            <Button>Read the Release Workflow</Button>
          </Link>
          <Link href="/security">
            <Button variant="secondary">Inspect Security Architecture</Button>
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
