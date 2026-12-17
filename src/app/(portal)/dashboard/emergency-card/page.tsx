"use client";

import s from "../safety.module.css";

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
import { useAccessibility } from "@/components/providers/accessibility-provider";

import { AlertDialog } from "@/components/ui/alert-dialog";

type SharedFields = { show_blood_group: boolean; show_allergies: boolean; show_emergency_contacts: boolean };

export default function EmergencyCardPage() {
  const { toast } = useToast();
  const { t } = useAccessibility();
  const [estateId, setEstateId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedActive, setSavedActive] = useState<boolean | null>(null);
  const [savedFields, setSavedFields] = useState<SharedFields>();
  const [edited, setEdited] = useState(false);
  const [rotating, setRotating] = useState(false);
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
          setSavedFields(data.card);
          setSavedActive(data.card ? Boolean(data.card.is_active && !data.card.revoked_at) : null);
          if (data.estate?.id) setEstateId(data.estate.id);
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
        toast({ kind: "error", title: t("saveFailed"), recovery: t("emergencyCardSaveUnconfirmed") });
        return;
      }
      if (!data.card) throw new Error(t("missingSavedCard"));
      setSavedFields(data.card);
      setEdited(false);
      setRotating(false);
      setSavedActive(Boolean(data.card.is_active && !data.card.revoked_at));
      setQrDataUrl(data.qrDataUrl);
      setPublicUrl(data.publicUrl);
      toast({
        kind: "success",
        title: rotateToken
          ? t("qrTokenRotated")
          : t("emergencyCardUpdated"),
      });
    } catch {
      setSaveError(true);
      toast({ kind: "error", title: t("saveNotConfirmed"), recovery: t("emergencyCardRefreshBeforeShare") });
    } finally {
      setSaving(false);
    }
  };

  const canShare = savedActive === true && !!qrDataUrl && !!publicUrl && !saveError && !saving;
  const statusLabel = saving ? t("savingEllipsis") : saveError ? t("saveNotConfirmed") : savedActive === null ? t("notGenerated") : savedActive === false ? t("revoked") : canShare ? t("activeScannable") : t("qrUnavailable");

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (loadError) return (
    <Card className="space-y-3">
      <h1 className="text-lg font-semibold">{t("emergencyCardLoadFailed")}</h1>
      <p role="alert" className="text-sm text-[var(--text-secondary)]">{t("emergencyCardCheckRetry")}</p>
      <Button onClick={reloadCard}>{t("tryAgain")}</Button>
    </Card>
  );

  return (
    <div className={s.page}>
      <header className={s.heading}><div><p>{t("emergencyCard")}</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("qrEmergencyInformationCard")}
        </h1>
        <div className="text-ink-muted">{t("qrCardDescription")}</div>
      </div></header>

      <div className={s.review}>
        <div className={s.editor}>
          <form onChange={() => setEdited(true)}
            onSubmit={(e) => {
              e.preventDefault();
              save(false);
            }}
            className="space-y-4"
          >
            <fieldset disabled={saving} className="space-y-4 min-w-0">
            <h2>What should a responder know?</h2>
            <div>
              <FieldLabel htmlFor="prefName">{t("ownerOnlyCardLabel")}</FieldLabel>
              <Input
                id="prefName"
                required
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder={t("emergencyCard")}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="blood">{t("bloodGroup")}</FieldLabel>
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
                    className="accent-accent"
                  />
                  {t("showBloodGroupPublicly")}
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
                    className="accent-accent"
                  />
                  {t("showAllergiesPublicly")}
                </label>
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2>{t("emergencyContacts")}</h2>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={emergencyContacts.length >= 4}
                  onClick={() => { setEdited(true); setEmergencyContacts((contacts) => [
                      ...contacts,
                      { name: "", phone: "" },
                    ]); }}
                >
                  <Plus className="size-4" /> {t("addContact")}
                </Button>
              </div>
              {emergencyContacts.map((contact, index) => (
                <div key={index} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
                  <Input
                    required
                    aria-label={`${t("emergencyContact")} ${index + 1} ${t("name")}`}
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
                    placeholder={t("contactName")}
                  />
                  <Input
                    required
                    type="tel"
                    aria-label={`${t("emergencyContact")} ${index + 1} ${t("phone")}`}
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
                    placeholder={t("phoneNumber")}
                  />
                  {emergencyContacts.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`${t("remove")} ${t("emergencyContact")} ${index + 1}`}
                      onClick={() => { setEdited(true); setEmergencyContacts((contacts) =>
                          contacts.filter((_, itemIndex) => itemIndex !== index)
                        ); }}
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
                  className="accent-accent"
                />
                {t("showEmergencyContactsPublicly")}
              </label>
            </div>

            <div>
              <FieldLabel htmlFor="inst">{t("privateOwnerNote")}</FieldLabel>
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
                {t("enablePublicQrAccess")}
              </label>
            </div>

            <div className={s.saveBar + " de-glass"}>
              <Button type="submit" disabled={saving || !estateId}>{saving ? t("savingEllipsis") : t("saveGenerateQr")}</Button>
              {publicUrl && (
                <AlertDialog open={rotating} onOpenChange={setRotating}
                  trigger={<Button type="button" variant="secondary" disabled={saving || !estateId}>
                    <RefreshCw className="size-4" />{t("rotateToken")}
                  </Button>}
                  heading="Replace this QR code?"
                  description="This saves your edits and stops the old link from working. Replace any printed copies you’ve shared."
                  confirmLabel={t("rotateToken")} busy={saving} onConfirm={() => void save(true)} />
              )}
            </div>
            </fieldset>
          </form>
        </div>

        <Card material="glass" className={s.pass}>
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <QrCode className="w-4 h-4 text-accent" />
              <h2 className="text-base font-semibold">{t("liveQrPass")}</h2>
            </div>
            <div role="status">
              <Badge tone={canShare ? "emerald" : "rose"}>{statusLabel}</Badge>
            </div>
            {saveError && (
              <Button variant="secondary" onClick={reloadCard}>{t("refreshSavedStatus")}</Button>
            )}
            {!saveError && edited && (
              <p className="text-xs text-[var(--text-secondary)]">{t("visibilityAfterSave")}</p>
            )}
          </div>

          {canShare && qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt={t("emergencyQrCodeAlt")}
              className="w-52 h-52 rounded-xl border border-[var(--border)] bg-white p-2"
            />
          ) : (
            <div className="w-52 h-52 rounded-xl border border-dashed border-[var(--border)] flex items-center justify-center text-xs text-[var(--text-secondary)] px-4">
              {saving ? t("savingCard") : saveError ? t("refreshVerifyQr") : savedActive === false ? t("publicAccessRevoked") : t("saveFormGenerateQr")}
            </div>
          )}

          {canShare && publicUrl && (
            <Link
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
            >
              {t("openPublicCardView")} <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}

          {canShare && savedFields && <div className="text-sm" aria-live="polite">
            <strong>Shared on scan</strong>
            <p className="text-ink-muted">{[
              savedFields.show_blood_group && t("bloodGroup"),
              savedFields.show_allergies && "Allergies",
              savedFields.show_emergency_contacts && t("emergencyContacts"),
            ].filter(Boolean).join(" · ") || "No optional fields"}</p>
          </div>}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--text-secondary)] flex items-start gap-2 text-left">
            <Shield className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <span>
              {t("qrTokenPrivacyNotice")}
            </span>
          </div>
          <div className="w-full border-t border-[var(--border)] pt-3 text-left">
            <h3 className="text-sm font-semibold">{t("recentPublicAccess")}</h3>
            {publicAccessLog.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                {t("noPublicQrViews")}
              </p>
            ) : (
              <ul className="mt-2 space-y-2 text-xs text-[var(--text-secondary)]">
                {publicAccessLog.map((entry, index) => (
                  <li key={`${entry.created_at}-${index}`}>
                    {new Date(entry.created_at).toLocaleString()} · {t("fieldsShown")}:{" "}
                    {entry.fields_shown.join(", ") || t("none")}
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
