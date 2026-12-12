import Image from "next/image";
import { HeartPulse, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./emergency-card-view.module.css";

export interface EmergencyCardDetails {
  preferredName?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  medicalNotes?: string;
  generalInstructions?: string;
  updatedAt?: string;
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export function EmergencyCardView({ card, qrSrc, preview = false, printable }: { card: EmergencyCardDetails; qrSrc?: string; preview?: boolean; printable?: boolean }) {
  const phone = card.emergencyContactPhone?.trim();
  const number = phone?.replace(/[^+\d]/g, "");
  const callable = number && /^\+?\d{3,15}$/.test(number);
  const updated = Date.parse(card.updatedAt ?? "");
  const Heading = preview ? "h2" : "h1";

  return (
    <article data-emergency-print={printable || undefined} className={cn(styles.card, "mx-auto max-w-xl space-y-5 rounded-xl border border-line bg-surface p-5 text-xl text-ink sm:p-7")}>
      <header>
        <p className="text-sm font-medium text-ink-muted">Emergency information</p>
        <Heading className="mt-1 break-words font-serif text-4xl font-semibold leading-tight">{card.preferredName || "Emergency card"}</Heading>
      </header>
      {(card.bloodGroup || card.medicalNotes) && (
        <section className={cn(styles.medical, "space-y-2 rounded-lg border-2 border-danger bg-danger-soft p-4")} aria-label="Medical information">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><HeartPulse aria-hidden className="size-5 text-danger" />Medical</h2>
          {card.bloodGroup && <p>Blood group <strong>{card.bloodGroup}</strong></p>}
          {card.medicalNotes && <p className="whitespace-pre-line break-words leading-relaxed">{card.medicalNotes}</p>}
        </section>
      )}
      {(card.emergencyContactName || phone) && (
        <section className="space-y-2" aria-label="Primary emergency contact">
          <h2 className="text-xl font-semibold">Primary emergency contact</h2>
          <p className="break-words">{card.emergencyContactName}</p>
          {phone && (callable && !preview
            ? <a href={`tel:${number}`} className={cn(styles.call, "flex min-h-14 w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 font-medium text-on-accent")}>
                <Phone aria-hidden className="size-5 shrink-0" /> Call {phone}
              </a>
            : <p className="font-mono text-base">{phone}</p>)}
        </section>
      )}
      {card.generalInstructions && <p className="whitespace-pre-line break-words leading-relaxed">{card.generalInstructions}</p>}
      <footer className="border-t border-line pt-3 text-sm text-ink-muted">
        {Number.isFinite(updated) && <p>Last updated <time dateTime={card.updatedAt}>{dateFormat.format(updated)}</time></p>}
        <p>Shared by the card owner through DigitalEstate.</p>
      </footer>
      {qrSrc && <Image className={styles.printQr} src={qrSrc} unoptimized width={112} height={112} alt="QR code for the public emergency card" />}
    </article>
  );
}
