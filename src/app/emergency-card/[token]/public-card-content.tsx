"use client";

import Link from "next/link";
import { AlertTriangle, HeartPulse, Phone, Shield } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { AccessibilityControls } from "@/components/ui/accessibility-controls";
import { Card } from "@/components/ui/primitives";

export interface PublicEmergencyCardView {
  active: boolean;
  bloodGroup?: string;
  allergies?: string;
  emergencyContacts?: Array<{ name: string; phone: string }>;
}

export function PublicCardContent({
  card,
}: {
  card: PublicEmergencyCardView | null;
}) {
  const { t } = useAccessibility();
  const invalid = !card;
  const revoked = card !== null && !card.active;

  return (
    <main className="min-h-screen bg-[var(--bg)] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <AccessibilityControls className="justify-end" />
        <div className="flex justify-center">
          <Link href="/">
            <DigitalEstateLogo />
            <span className="sr-only"> home</span>
          </Link>
        </div>

        {invalid || revoked ? (
          <Card role="alert" aria-labelledby="emergency-card-state-title" className="space-y-3 p-8 text-center">
            <AlertTriangle aria-hidden="true" className="mx-auto size-8 text-[var(--text-primary)]" />
            <h1 id="emergency-card-state-title" className="text-xl font-semibold">
              {invalid ? t("emergencyCardNotFound") : t("emergencyCardRevoked")}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {invalid ? t("emergencyCardInvalid") : t("emergencyCardRevokedDescription")}
            </p>
          </Card>
        ) : (
          <Card
            aria-labelledby="emergency-card-title"
            className="space-y-5 border-[var(--accent)] p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--accent-text)]">
                  {t("publicEmergencyInformation")}
                </p>
                <h1 id="emergency-card-title" className="mt-1 text-2xl font-semibold">
                  {t("emergencyMedicalCard")}
                </h1>
              </div>
              <HeartPulse aria-hidden="true" className="size-7 shrink-0 text-[var(--accent-text)]" />
            </div>

            {card.emergencyContacts && card.emergencyContacts.length > 0 && (
              <section aria-labelledby="emergency-contacts-heading" className="space-y-3">
                <h2 id="emergency-contacts-heading" className="text-sm font-medium">
                  {t("emergencyContacts")}
                </h2>
                {card.emergencyContacts.map((contact, index) => (
                  <div
                    key={`${contact.name}-${index}`}
                    className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4"
                  >
                    <p className="text-base font-semibold">{contact.name}</p>
                    <p className="flex items-center gap-2 font-mono text-sm">
                      <Phone aria-hidden="true" className="size-4" />
                      <a href={`tel:${contact.phone}`} className="underline underline-offset-2">
                        {contact.phone}
                      </a>
                    </p>
                  </div>
                ))}
              </section>
            )}

            {card.bloodGroup && (
              <p className="text-sm">
                <span className="text-[var(--text-secondary)]">{t("bloodGroup")}: </span>
                <span className="font-semibold">{card.bloodGroup}</span>
              </p>
            )}

            {card.allergies && (
              <section aria-labelledby="allergies-heading" className="space-y-1">
                <h2 id="allergies-heading" className="text-sm font-medium">
                  {t("allergies")}
                </h2>
                <p className="text-sm leading-relaxed">{card.allergies}</p>
              </section>
            )}

            <aside className="flex items-start gap-2 border-t border-[var(--border)] pt-3 text-sm text-[var(--text-secondary)]">
              <Shield aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--accent-text)]" />
              <p>
                <strong className="text-[var(--text-primary)]">{t("securityNotice")}: </strong>
                {t("securityNoticeBody")}
              </p>
            </aside>
          </Card>
        )}
      </div>
    </main>
  );
}
