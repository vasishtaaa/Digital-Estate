import React from "react";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { Button } from "@/components/ui/primitives";

export const metadata = { title: "How It Works" };

const STEPS = [
  {
    step: "01",
    title: "Encrypt & Catalog Essential Assets",
    body: "Estate owners record categorized asset references and upload PDFs, images, or text records. Files are validated by magic-byte signature and encrypted server-side with AES-256-GCM before entering private storage.",
  },
  {
    step: "02",
    title: "Assign Granular Beneficiary Permissions",
    body: "Invite family members by email and grant per-asset View, Download, or View & Download permissions. Beneficiaries can inspect only their own assignments once unlocked—never another beneficiary's assets.",
  },
  {
    step: "03",
    title: "Appoint Independent Trusted Verifiers",
    body: "Appoint at least two independent verifiers (such as legal counsel, a physician, or a family friend) to review emergency evidence. Verifiers have no automatic visibility into your encrypted vault.",
  },
  {
    step: "04",
    title: "Schedule Safety Check-ins (Dead Man's Switch)",
    body: "Choose 7, 15, 30, 60, 90, or custom day intervals. Missed check-ins trigger reminders and shift the estate to Verification Required after the grace period—never releasing files automatically.",
  },
  {
    step: "05",
    title: "Verify Quorum & Clear Waiting Period",
    body: "When a beneficiary submits an emergency request with supporting evidence, the owner is notified immediately. Independent verifiers vote; once the quorum approves and the waiting period elapses without owner cancellation, time-limited grants unlock authorized assets.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main className="flex-1 mx-auto max-w-4xl px-4 sm:px-6 py-16 space-y-10">
        <div className="space-y-3">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-500">
            Conditional Release Lifecycle
          </p>
          <h1 className="font-editorial text-4xl tracking-tight">
            How DigitalEstate protects privacy before and during an emergency
          </h1>
        </div>

        <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {STEPS.map((s) => (
            <li
              key={s.step}
              className="py-6 flex flex-col sm:flex-row sm:items-baseline gap-3 sm:gap-8"
            >
              <span className="text-xs font-mono font-semibold text-emerald-500 shrink-0 w-16">
                STEP {s.step}
              </span>
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold">{s.title}</h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {s.body}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div>
          <Link href="/demo">
            <Button>Try the 5-Minute Interactive Demo</Button>
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
