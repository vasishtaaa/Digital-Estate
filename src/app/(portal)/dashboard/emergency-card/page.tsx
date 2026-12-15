"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Plus, QrCode, RefreshCw, Shield, Trash2 } from "lucide-react";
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
  const [savedActive, setSavedActive] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [preferredName, setPreferredName] = useState("");
  const [emergencyContacts, setEmergencyContacts] = useState([{ name: "", phone: "" }]);
  const [bloodGroup, setBloodGroup] = useState("");
  const [allergies, setAllergies] = useState("");
  const [instructions, setInstructions] = useState("");
  const [showBloodGroup, setShowBloodGroup] = useState(false);
  const [showAllergies, setShowAllergies] = useState(false);
  const [showEmergencyContacts, setShowEmergencyContacts] = useState(false);
  const [publicAccessLog, setPublicAccessLog] = useState<
    Array<{ created_at: string; fields_shown: string[] }>
  >([]);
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
          setEstateId(data.estate.id);
          setQrDataUrl(data.qrDataUrl);
          setPublicUrl(data.publicUrl);
          setPublicAccessLog(data.publicAccessLog ?? []);
          if (data.card) {
            setPreferredName(data.card.preferred_name);
            setEmergencyContacts(
              data.card.emergency_contacts?.length
                ? data.card.emergency_contacts
                : [{
                    name: data.card.emergency_contact_name,
                    phone: data.card.emergency_contact_phone,
                  }]
            );
            setBloodGroup(data.card.blood_group);
            setAllergies(data.card.medical_notes);
            setInstructions(data.card.general_instructions);
            setShowBloodGroup(data.card.show_blood_group);
            setShowAllergies(data.card.show_allergies);
            setShowEmergencyContacts(data.card.show_emergency_contacts);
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
        emergencyContacts,
        bloodGroup,
        allergies,
        generalInstructions: instructions,
        showBloodGroup,
        showAllergies,
        showEmergencyContacts,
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
          Generate a revocable public QR page. Only blood group, allergies, and
          emergency contacts you explicitly select are visible.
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
            <fieldset disabled={saving} className="space-y-4 min-w-0">
            <div>
              <FieldLabel htmlFor="prefName">Owner-only card label (not public)</FieldLabel>
              <Input
                id="prefName"
                required
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder="Emergency card"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="blood">Blood Group</FieldLabel>
                <Input
                  id="blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder="O+"
                />
                <label className="mt-2 flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={showBloodGroup}
                    onChange={(event) => setShowBloodGroup(event.target.checked)}
                    className="accent-emerald-500"
                  />
                  Show blood group publicly
                </label>
              </div>
              <div>
                <FieldLabel htmlFor="allergies">Allergies</FieldLabel>
                <Input
                  id="allergies"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g., Penicillin"
                />
                <label className="mt-2 flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={showAllergies}
                    onChange={(event) => setShowAllergies(event.target.checked)}
                    className="accent-emerald-500"
                  />
                  Show allergies publicly
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <FieldLabel>Emergency contacts</FieldLabel>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={emergencyContacts.length >= 4}
                  onClick={() =>
                    setEmergencyContacts((contacts) => [
                      ...contacts,
                      { name: "", phone: "" },
                    ])
                  }
                >
                  <Plus className="size-4" /> Add contact
                </Button>
              </div>
              {emergencyContacts.map((contact, index) => (
                <div key={index} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
                  <Input
                    required
                    aria-label={`Emergency contact ${index + 1} name`}
                    value={contact.name}
                    onChange={(event) =>
                      setEmergencyContacts((contacts) =>
                        contacts.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, name: event.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="Contact name"
                  />
                  <Input
                    required
                    type="tel"
                    aria-label={`Emergency contact ${index + 1} phone`}
                    value={contact.phone}
                    onChange={(event) =>
                      setEmergencyContacts((contacts) =>
                        contacts.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, phone: event.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="Phone number"
                  />
                  {emergencyContacts.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Remove emergency contact ${index + 1}`}
                      onClick={() =>
                        setEmergencyContacts((contacts) =>
                          contacts.filter((_, itemIndex) => itemIndex !== index)
                        )
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={showEmergencyContacts}
                  onChange={(event) => setShowEmergencyContacts(event.target.checked)}
                  className="accent-emerald-500"
                />
                Show emergency contacts publicly
              </label>
            </div>

            <div>
              <FieldLabel htmlFor="inst">Private owner note (never shown publicly)</FieldLabel>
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
                Enable public QR access (uncheck and save to revoke)
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" disabled={saving || !estateId}>{saving ? "Saving…" : "Save & Generate QR"}</Button>
              {publicUrl && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={saving || !estateId}
                  onClick={() => save(true)}
                >
                  <RefreshCw className="w-4 h-4" />
                  Rotate Token
                </Button>
              )}
            </div>
            </fieldset>
          </form>
        </Card>

        <Card className="flex flex-col items-center justify-between text-center gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-500" />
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
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt="DigitalEstate Emergency QR Code"
              className="w-52 h-52 rounded-xl border border-[var(--border)] bg-white p-2"
            />
          ) : (
            <div className="w-52 h-52 rounded-xl border border-dashed border-[var(--border)] flex items-center justify-center text-xs text-[var(--text-secondary)] px-4">
              {saving ? "Saving your card…" : saveError ? "Refresh to verify the saved QR before sharing." : savedActive === false ? "Public access is revoked. Enable and save to reactivate." : "Save the form to generate a revocable QR code."}
            </div>
          )}

          {canShare && publicUrl && (
            <Link
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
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
          <div className="w-full border-t border-[var(--border)] pt-3 text-left">
            <h3 className="text-sm font-semibold">Recent public access</h3>
            {publicAccessLog.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                No public QR views have been recorded.
              </p>
            ) : (
              <ul className="mt-2 space-y-2 text-xs text-[var(--text-secondary)]">
                {publicAccessLog.map((entry, index) => (
                  <li key={`${entry.created_at}-${index}`}>
                    {new Date(entry.created_at).toLocaleString()} · Fields shown:{" "}
                    {entry.fields_shown.join(", ") || "none"}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
