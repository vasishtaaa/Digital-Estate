import { TranslatedText } from "@/components/ui/translated-text";
import React from "react";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { EditorialContents } from "@/components/layout/editorial-contents";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "About DigitalEstate" };

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main id="main" className="w-full flex-1 space-y-10 px-(--gutter) py-12">
        <div className="space-y-4 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-accent">
            About DigitalEstate
          </p>
          <h1 className="font-editorial text-[clamp(2.25rem,4vw,4.6rem)] leading-tight tracking-tight">
            <TranslatedText name="aboutHeading" />
          </h1>
          <p className="text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            When an individual passes away unexpectedly or becomes medically
            incapacitated, families often struggle to locate insurance policies, property
            deeds, loan statements, and recovery contacts. Ordinary cloud storage drives
            either share everything continuously or lock dependents out altogether.
          </p>
        </div>

        <EditorialContents sections={[{ id: "role", title: "What DigitalEstate does" }, { id: "scope", title: "Legal and credential scope" }]}>
          <section id="role" className="scroll-mt-24 space-y-2">
            <h2 className="text-base font-semibold">Operational Role</h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              DigitalEstate catalogs essential asset references across 11 categories,
              encrypts attached documents with AES-256-GCM, links beneficiaries with
              per-asset rules, and coordinates multi-person emergency verification.
            </p>
          </section>
          <section id="scope" className="scroll-mt-24 space-y-2">
            <h2 className="text-base font-semibold">Legal &amp; Credential Scope</h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              DigitalEstate supports authorized information handoff and organizational
              readiness. It does not replace a legally binding will or automatically
              transfer property title or financial custody, and it warns against storing
              raw banking passwords, PINs, OTPs, or cryptocurrency seed phrases.
            </p>
          </section>
        </EditorialContents>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-[var(--border)]">
          <Link href="/how-it-works" className={buttonVariants()}>Read the release workflow</Link>
          <Link href="/security" className={buttonVariants({ variant: "secondary" })}>Review security controls</Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
