"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ExternalLink, QrCode, RefreshCw, Shield } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { EmergencyCardView, type EmergencyCardDetails } from "@/components/estate/emergency-card-view";
import { AlertDialog } from "@/components/ui/alert-dialog";

export default function EmergencyCardPage() {
  const { toast } = useToast();
  const [estateId, setEstateId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedActive, setSavedActive] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [savedCard, setSavedCard] = useState<EmergencyCardDetails>();

  const [preferredName, setPreferredName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [instructions, setInstructions] = useState("");
  const [isActive, setIsActive] = useState(true);

  function reloadCard() {
    setLoading(true);
    setLoadError(false);
    setSaveError(false);
    setLoadAttempt((n) => n + 1);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/emergency-card")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          setSavedActive(data.card ? Boolean(data.card.is_active && !data.card.revoked_at) : null);
          setEstateId(data.estate?.id ?? "");
          setQrDataUrl(data.qrDataUrl);
          setPublicUrl(data.publicUrl);
          if (data.card) {
            setSavedCard({ preferredName: data.card.preferred_name, emergencyContactName: data.card.emergency_contact_name,
              emergencyContactPhone: data.card.emergency_contact_phone, bloodGroup: data.card.blood_group,
              medicalNotes: data.card.medical_notes, generalInstructions: data.card.general_instructions, updatedAt: data.card.updated_at });
            setPreferredName(data.card.preferred_name);
            setContactName(data.card.emergency_contact_name);
            setContactPhone(data.card.emergency_contact_phone);
            setBloodGroup(data.card.blood_group);
            setMedicalNotes(data.card.medical_notes);
            setInstructions(data.card.general_instructions);
            setIsActive(data.card.is_active);
          }
        } else {
          setLoadError(true);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  const save = async (rotateToken = false) => {
    if (saving || !estateId || loadError) return;
    setSaving(true);
    setSaveError(false);
    try {
    const res = await fetch("/api/emergency-card", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estateId,
        preferredName,
        emergencyContactName: contactName,
        emergencyContactPhone: contactPhone,
        bloodGroup,
        medicalNotes,
        generalInstructions: instructions,
        isActive,
        rotateToken,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSaveError(true);
      toast({ kind: "error", title: "Save failed", recovery: "Could not confirm the card was saved. Refresh to check its live status before sharing." });
      return;
    }
    if (!data.card) throw new Error("Missing saved card");
    setSavedActive(Boolean(data.card.is_active && !data.card.revoked_at));
    setQrDataUrl(data.qrDataUrl);
    setPublicUrl(data.publicUrl);
    setSavedCard({ preferredName, emergencyContactName: contactName, emergencyContactPhone: contactPhone,
      bloodGroup, medicalNotes, generalInstructions: instructions, updatedAt: data.card.updated_at });
    setRevokeOpen(false);
    toast({
      kind: "success",
      title: rotateToken
        ? "QR token rotated (previous QR invalidated)"
        : "Emergency Information Card updated",
    });
    } catch {
      setSaveError(true);
      toast({ kind: "error", title: "Save not confirmed", recovery: "Check your connection and refresh before sharing the QR." });
    } finally {
      setSaving(false);
    }
  };

  const canShare = savedActive === true && !!qrDataUrl && !!publicUrl && !saveError && !saving;
  const statusLabel = saving ? "Saving…" : saveError ? "Save not confirmed" : savedActive === null ? "Not generated" : savedActive === false ? "Revoked" : canShare ? "Active & Scannable" : "QR unavailable";

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (loadError) return (
    <Card className="space-y-3">
      <h1 className="text-lg font-semibold">Unable to load emergency card</h1>
      <p role="alert" className="text-sm text-[var(--text-secondary)]">Your saved card could not be checked. Retry before sharing a QR.</p>
      <Button onClick={reloadCard}>Try again</Button>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          QR Emergency Information Card
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Generate a revocable random QR URL displaying only explicit public emergency
          contacts—never private vault data or beneficiary names.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (savedActive && !isActive) setRevokeOpen(true);
              else void save(false);
            }}
            className="space-y-4"
          >
            <fieldset disabled={saving} className="space-y-4 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="prefName">Preferred Name</FieldLabel>
                <Input
                  id="prefName"
                  required
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                  placeholder="Eleanor Vance"
                />
              </div>
              <div>
                <FieldLabel htmlFor="blood">Blood Group (Optional)</FieldLabel>
                <Input
                  id="blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder="O+"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="cName">Emergency Contact Name</FieldLabel>
                <Input
                  id="cName"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Marcus Vance (Spouse)"
                />
              </div>
              <div>
                <FieldLabel htmlFor="cPhone">Emergency Contact Phone</FieldLabel>
                <Input
                  id="cPhone"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+1 (555) 234-8910"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="med">Medical Allergies / Notes (Public)</FieldLabel>
              <Input
                id="med"
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder="e.g., Penicillin allergy"
              />
            </div>

            <div>
              <FieldLabel htmlFor="inst">General Responder Instructions</FieldLabel>
              <Textarea
                id="inst"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="cardActive"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-accent"
              />
              <label htmlFor="cardActive" className="text-sm">
                Enable public QR access (uncheck and save to revoke)
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" disabled={saving || !estateId}>{saving ? "Saving…" : "Save & Generate QR"}</Button>
              {publicUrl && (
                <ConfirmedAction
                  trigger={<Button type="button" variant="secondary" disabled={saving || !estateId || !isActive}><RefreshCw aria-hidden className="size-4" />Replace QR code</Button>}
                  heading="Replace the public QR code?"
                  consequence="The current QR code and link will stop opening this card. Share the new code with the people who need it."
                  confirmLabel="Replace QR code"
                  onConfirm={() => save(true)}
                />
              )}
            </div>
            </fieldset>
          </form>
          <AlertDialog open={revokeOpen} onOpenChange={setRevokeOpen} heading="Revoke public card access?"
            description="People who scan the current code will see the unavailable page. You can restore public access by saving the card again."
            confirmLabel="Revoke public access" busy={saving} onConfirm={() => { void save(false); }} />
        </Card>

        <Card className="flex flex-col items-center justify-between text-center gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <QrCode className="w-4 h-4 text-accent" />
              <h2 className="text-base font-semibold">Live QR Pass</h2>
            </div>
            <div role="status">
              <Badge tone={canShare ? "emerald" : "rose"}>{statusLabel}</Badge>
            </div>
            {saveError && (
              <Button variant="secondary" onClick={reloadCard}>Refresh saved status</Button>
            )}
            {!saveError && savedActive !== null && isActive !== savedActive && (
              <p className="text-xs text-[var(--text-secondary)]">Visibility changes take effect after saving.</p>
            )}
          </div>

          {canShare && qrDataUrl ? (
            <Image
              src={qrDataUrl}
              unoptimized
              width={208}
              height={208}
              alt="DigitalEstate Emergency QR Code"
              className="w-52 h-52 rounded-xl border border-[var(--border)] bg-white p-2"
            />
          ) : (
            <div className="w-52 h-52 rounded-xl border border-dashed border-[var(--border)] flex items-center justify-center text-xs text-[var(--text-secondary)] px-4">
              {saving ? "Saving your card…" : saveError ? "Refresh to verify the saved QR before sharing." : savedActive === false ? "Public access is revoked. Enable and save to reactivate." : "Save the form to generate a revocable QR code."}
            </div>
          )}

          {canShare && publicUrl && (
            <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-accent hover:underline"
            >
              Open Public Card View <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {qrDataUrl && <a href={qrDataUrl} download="digitalestate-emergency-qr.png" className="inline-flex min-h-11 items-center text-sm text-accent underline">Download PNG</a>}
            {savedCard && <Button type="button" variant="secondary" onClick={() => window.print()}>Print card</Button>}
            </div>
          )}

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-[11px] text-[var(--text-secondary)] flex items-start gap-2 text-left">
            <Shield className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <span>
              The QR encodes only a random URL token—zero private data is embedded in the
              QR image.
            </span>
          </div>
        </Card>
      </div>
      <section aria-label="Live preview" className="space-y-3 print:hidden">
        <h2 className="font-serif text-2xl font-semibold">Live preview</h2>
        <EmergencyCardView preview card={{ preferredName, emergencyContactName: contactName, emergencyContactPhone: contactPhone,
          bloodGroup, medicalNotes, generalInstructions: instructions, updatedAt: savedCard?.updatedAt }} />
      </section>
      {canShare && savedCard && qrDataUrl && <div className="hidden print:block" aria-hidden>
        <EmergencyCardView card={savedCard} qrSrc={qrDataUrl} preview printable />
      </div>}
    </div>
  );
}
