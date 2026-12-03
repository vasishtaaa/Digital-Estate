"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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

export default function EmergencyCardPage() {
  const { toast } = useToast();
  const [estateId, setEstateId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [preferredName, setPreferredName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [instructions, setInstructions] = useState("");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/emergency-card")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setEstateId(data.estate.id);
          setQrDataUrl(data.qrDataUrl);
          setPublicUrl(data.publicUrl);
          if (data.card) {
            setPreferredName(data.card.preferred_name);
            setContactName(data.card.emergency_contact_name);
            setContactPhone(data.card.emergency_contact_phone);
            setBloodGroup(data.card.blood_group);
            setMedicalNotes(data.card.medical_notes);
            setInstructions(data.card.general_instructions);
            setIsActive(data.card.is_active);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (rotateToken = false) => {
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
      toast({ kind: "error", title: "Save failed", description: data.error });
      return;
    }
    setQrDataUrl(data.qrDataUrl);
    setPublicUrl(data.publicUrl);
    toast({
      kind: "success",
      title: rotateToken
        ? "QR token rotated (previous QR invalidated)"
        : "Emergency Information Card updated",
    });
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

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
              save(false);
            }}
            className="space-y-4"
          >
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
                className="accent-emerald-500"
              />
              <label htmlFor="cardActive" className="text-sm">
                Card QR link is active (uncheck to revoke public display)
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit">Save &amp; Generate QR</Button>
              {publicUrl && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => save(true)}
                >
                  <RefreshCw className="w-4 h-4" />
                  Rotate Token
                </Button>
              )}
            </div>
          </form>
        </Card>

        <Card className="flex flex-col items-center justify-between text-center gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-500" />
              <h2 className="text-base font-semibold">Live QR Pass</h2>
            </div>
            <Badge tone={isActive ? "emerald" : "rose"}>
              {isActive ? "Active & Scannable" : "Revoked"}
            </Badge>
          </div>

          {qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt="DigitalEstate Emergency QR Code"
              className="w-52 h-52 rounded-xl border border-[var(--border)] bg-white p-2"
            />
          ) : (
            <div className="w-52 h-52 rounded-xl border border-dashed border-[var(--border)] flex items-center justify-center text-xs text-[var(--text-secondary)] px-4">
              Save the form to generate a revocable QR code.
            </div>
          )}

          {publicUrl && (
            <Link
              href={publicUrl.replace(/^https?:\/\/[^/]+/, "")}
              target="_blank"
              className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:underline"
            >
              Open Public Card View <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-[11px] text-[var(--text-secondary)] flex items-start gap-2 text-left">
            <Shield className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              The QR encodes only a random URL token—zero private data is embedded in the
              QR image.
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
