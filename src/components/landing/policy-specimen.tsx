"use client";

import React, { useState } from "react";



interface StageSpec {
  id: string;
  label: string;
  estateState: string;
  ownerSignal: string;
  verifierCount: string;
  spouseAssetState: "Locked (AES-256-GCM)" | "Unlocked (30d Grant)";
  siblingAssetState: "Locked (AES-256-GCM)";
  note: string;
}

const STAGES: StageSpec[] = [
  {
    id: "active",
    label: "1. Routine Check-in",
    estateState: "ACTIVE",
    ownerSignal: "Confirmed 4 days ago",
    verifierCount: "0 / 2 active",
    spouseAssetState: "Locked (AES-256-GCM)",
    siblingAssetState: "Locked (AES-256-GCM)",
    note: "All documents remain encrypted at rest. Beneficiaries see only that they are listed.",
  },
  {
    id: "missed",
    label: "2. Missed Deadline",
    estateState: "VERIFICATION REQUIRED",
    ownerSignal: "Grace window elapsed",
    verifierCount: "Notified",
    spouseAssetState: "Locked (AES-256-GCM)",
    siblingAssetState: "Locked (AES-256-GCM)",
    note: "Missed check-ins never release documents automatically. Verifiers are alerted to await evidence.",
  },
  {
    id: "review",
    label: "3. Quorum 1 of 2",
    estateState: "UNDER REVIEW",
    ownerSignal: "Alerted via email",
    verifierCount: "1 / 2 approved",
    spouseAssetState: "Locked (AES-256-GCM)",
    siblingAssetState: "Locked (AES-256-GCM)",
    note: "Spouse uploaded hospital documentation. Single approval cannot decrypt any asset.",
  },
  {
    id: "released",
    label: "4. Released to Spouse",
    estateState: "ACCESS GRANTED",
    ownerSignal: "48h window elapsed",
    verifierCount: "2 / 2 approved",
    spouseAssetState: "Unlocked (30d Grant)",
    siblingAssetState: "Locked (AES-256-GCM)",
    note: "Only the Spouse's requested Life Policy unlocks. Sibling's Property Deed stays encrypted.",
  },
];

export function PolicySpecimen() {
  const [activeId, setActiveId] = useState<string>("active");
  const current = STAGES.find((s) => s.id === activeId) ?? STAGES[0];

  return (
    <div className="border border-[var(--border)] rounded-xl bg-[var(--surface)] overflow-hidden">
      {/* Stage Switcher Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[var(--border)] bg-[var(--surface-muted)]">
        {STAGES.map((stage) => {
          const isCurrent = stage.id === current.id;
          return (
            <button
              key={stage.id}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => setActiveId(stage.id)}
              className={`min-h-11 cursor-pointer border-b-2 px-3.5 py-2.5 text-left text-xs font-medium outline-offset-[-3px] motion-safe:transition-colors motion-safe:duration-[var(--dur-1)] ${
                isCurrent
                  ? "border-accent text-[var(--text-primary)] bg-[var(--surface)]"
                  : "border-transparent text-ink-muted hover:bg-accent-soft hover:text-ink"
              }`}
            >
              {stage.label}
            </button>
          );
        })}
      </div>

      {/* Live Policy Inspection Table */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[var(--border)]">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
              Vance Estate Policy State
            </p>
            <p className="mt-0.5 font-mono text-base font-semibold text-accent">
              {current.estateState}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
              Approvals / Check-in
            </p>
            <p className="text-xs text-[var(--text-primary)] mt-1 font-mono">
              {current.verifierCount} · {current.ownerSignal}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto" role="region" aria-label="Example file access" tabIndex={0}>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)] font-mono uppercase text-[11px]">
                <th className="pb-2.5 pr-4 font-medium">Asset</th>
                <th className="pb-2.5 pr-4 font-medium">Assigned To</th>
                <th className="pb-2.5 font-medium text-right">File access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              <tr>
                <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                  Term Life Insurance Binder
                </td>
                <td className="py-3 pr-4 text-[var(--text-secondary)]">
                  Spouse (View &amp; Download)
                </td>
                <td
                  className={`py-3 text-right font-mono font-medium ${
                    current.spouseAssetState.startsWith("Unlocked")
                      ? "text-accent"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {current.spouseAssetState}
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                  Oakridge Residence Title Deed
                </td>
                <td className="py-3 pr-4 text-[var(--text-secondary)]">
                  Sibling (View &amp; Download)
                </td>
                <td className="py-3 text-right font-mono text-[var(--text-secondary)]">
                  {current.siblingAssetState}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
          <p aria-live="polite" className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {current.note}
          </p>

        </div>
      </div>
    </div>
  );
}
