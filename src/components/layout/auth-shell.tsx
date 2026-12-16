import { AccessibilityControls } from "@/components/ui/accessibility-controls";
import { TranslatedText } from "@/components/ui/translated-text";
import type { ReactNode } from "react";
import Link from "next/link";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Seal } from "@/components/ui/seal";

export function AuthShell({ heading, description, children }: { heading: string; description?: string; children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 py-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-line bg-surface shadow-(--shadow-2) md:min-h-[34rem] md:grid-cols-[0.85fr_1fr]">
        <div className="hidden content-center gap-6 border-r border-line bg-surface-muted px-10 py-12 md:grid">
          <Seal state="sealed" className="size-20" decorative />
          <p className="max-w-[19ch] font-sans text-4xl font-semibold leading-tight">A private archive for the people you trust.</p>
        </div>
        <div className="min-w-0">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-6">
            <Link href="/"><DigitalEstateLogo /></Link>
            <Link href="/" className="inline-flex min-h-11 items-center text-sm text-ink-muted hover:underline">Home</Link>
          </header>
          <div className="mx-auto max-w-md space-y-5 px-4 py-7 sm:px-7">
            <div className="space-y-2">
              <AccessibilityControls />
              <h1>{heading === "Recover account access" ? <TranslatedText name="recoverHeading" /> : heading === "Set a new password" ? <TranslatedText name="resetHeading" /> : heading === "Create your DigitalEstate" ? <TranslatedText name="createEstate" /> : heading}</h1>
              {description && <p className="text-sm text-ink-muted">{description}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
