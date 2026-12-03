import React from "react";
import Link from "next/link";
import { AlertTriangle, HeartPulse, Phone, Shield } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Card } from "@/components/ui/primitives";
import { getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Emergency Information Card" };

export default async function PublicEmergencyCardPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const card = await getSanitizedPublicEmergencyCard(token);

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex justify-center">
          <Link href="/">
            <DigitalEstateLogo />
          </Link>
        </div>

        {!card ? (
          <Card className="text-center space-y-3 p-8">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <h1 className="text-xl font-semibold">Emergency Card Not Found</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              This QR card link is invalid or has been rotated.
            </p>
          </Card>
        ) : !card.active ? (
          <Card className="text-center space-y-3 p-8">
            <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
            <h1 className="text-xl font-semibold">Emergency Card Revoked</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              The estate owner has deactivated or revoked this emergency QR link.
            </p>
          </Card>
        ) : (
          <Card className="space-y-5 p-6 border-emerald-500/30">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-emerald-500">
                  Public Emergency Information
                </p>
                <h1 className="text-2xl font-semibold mt-1">{card.preferredName}</h1>
              </div>
              <HeartPulse className="w-7 h-7 text-rose-400 shrink-0" />
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                Primary Emergency Contact
              </p>
              <p className="text-base font-semibold">{card.emergencyContactName}</p>
              <p className="text-sm text-emerald-400 flex items-center gap-2 font-mono">
                <Phone className="w-4 h-4" />
                {card.emergencyContactPhone}
              </p>
            </div>

            {card.bloodGroup && (
              <div className="text-sm">
                <span className="text-[var(--text-secondary)]">Blood Group: </span>
                <span className="font-semibold">{card.bloodGroup}</span>
              </div>
            )}

            {card.medicalNotes && (
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  Medical Notes
                </p>
                <p className="text-sm leading-relaxed">{card.medicalNotes}</p>
              </div>
            )}

            {card.generalInstructions && (
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  General Instructions
                </p>
                <p className="text-sm leading-relaxed">{card.generalInstructions}</p>
              </div>
            )}

            <div className="border-t border-[var(--border)] pt-3 flex items-start gap-2 text-xs text-[var(--text-secondary)]">
              <Shield className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Security notice: This card contains only owner-approved public emergency
                contacts. It provides zero access to encrypted vault documents, financial
                records, or beneficiary data.
              </span>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
