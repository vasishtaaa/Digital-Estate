"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileHeart,
  FolderKey,
  Lock,
  ShieldAlert,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { localizePermission, localizeStatus } from "@/i18n/format";
import { ASSET_CATEGORY_LABELS, type AssetCategory } from "@/types/database";
import { formatBytes, formatDateTime } from "@/lib/utils";

interface AssignedAssetView {
  id: string;
  name: string;
  category: AssetCategory;
  institution_name: string;
  masked_reference: string;
  description: string;
  access_conditions: string;
  permission_level: "view" | "download" | "view_and_download";
  is_released: boolean;
  grant_expires_at: string | null;
  files: Array<{
    id: string;
    sanitized_filename: string;
    mime_type: string;
    file_size_bytes: number;
    preview_safe: boolean;
  }>;
}

interface BeneficiaryEstateView {
  beneficiaryId: string;
  membershipStatus: string;
  relationship: string;
  estateId: string;
  estateName: string;
  estateStatus: string;
  ownerName: string;
  assignedAssets: AssignedAssetView[];
  releasedMessages: Array<{
    id: string;
    title: string;
    body: string;
    attachment_filename: string | null;
    created_at: string;
  }>;
}

interface BeneficiaryRequestView {
  id: string;
  estateId: string;
  estate_id: string;
  estateName: string;
  reason: string;
  explanation: string;
  status: string;
  required_approvals_snapshot: number;
  waiting_period_ends_at: string | null;
  submitted_at: string;
  requestedAssets: Array<{ id: string; name: string }>;
  votes: Array<{ id: string; decision: string; comment: string }>;
  evidence: Array<{ id: string; original_filename: string; document_type: string }>;
}

export default function BeneficiaryPortalPage() {
  const { toast } = useToast();
  const { t } = useAccessibility();
  const [estates, setEstates] = useState<BeneficiaryEstateView[]>([]);
  const [requests, setRequests] = useState<BeneficiaryRequestView[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedEstateId, setSelectedEstateId] = useState("");
  const [reason, setReason] = useState<
    "deceased" | "incapacitated" | "medical_emergency" | "other"
  >("incapacitated");
  const [explanation, setExplanation] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceType, setEvidenceType] = useState("medical_record");
  const [submitting, setSubmitting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/beneficiary/estates"),
      fetch("/api/requests?scope=beneficiary"),
    ])
      .then(async ([eRes, rRes]) => {
        if (cancelled) return;
        if (eRes.ok && rRes.ok) {
          const eData = await eRes.json();
          const rData = await rRes.json();
          setEstates(eData.estates || []);
          setRequests(rData.requests || []);
          const firstAccepted = (eData.estates || []).find(
            (x: BeneficiaryEstateView) => x.membershipStatus === "accepted"
          );
          if (firstAccepted) {
            setSelectedEstateId((prev) => prev || firstAccepted.estateId);
            setSelectedAssetIds((prev) =>
              prev.length > 0
                ? prev
                : firstAccepted.assignedAssets.map((a: AssignedAssetView) => a.id)
            );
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
  }, [reloadKey]);

  const activeEstate = estates.find((e) => e.estateId === selectedEstateId);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEstateId || selectedAssetIds.length === 0) {
      toast({
        kind: "error",
        title: t("selectAssignedAsset"),
      });
      return;
    }

    setSubmitting(true);
    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estateId: selectedEstateId,
        reason,
        explanation,
        assetIds: selectedAssetIds,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSubmitting(false);
      toast({ kind: "error", title: t("submissionBlocked"), description: data.error });
      return;
    }

    if (evidenceFile) {
      const fd = new FormData();
      fd.append("file", evidenceFile);
      fd.append("documentType", evidenceType);
      fd.append("description", "Supporting documentation submitted with emergency request.");
      const evRes = await fetch(`/api/requests/${data.request.id}/evidence`, {
        method: "POST",
        body: fd,
      });
      if (!evRes.ok) {
        const evErr = await evRes.json().catch(() => ({}));
        toast({
          kind: "error",
          title: t("requestCreatedEvidenceFailed"),
          description: evErr.error,
        });
      }
    }

    setSubmitting(false);
    setExplanation("");
    setEvidenceFile(null);
    toast({
      kind: "success",
      title: t("requestSubmitted"),
      description: t("requestSubmittedDescription"),
    });
    await load();
  };

  const finalizeRelease = async (requestId: string) => {
    const res = await fetch(`/api/requests/${requestId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "release" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: t("waitingPeriodActive"), description: data.error });
      return;
    }
    toast({ kind: "success", title: t("recordsUnlocked") });
    await load();
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("beneficiaryTitle")}</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {t("beneficiaryDescription")}
        </p>
      </div>

      {estates.length === 0 ? (
        <EmptyState
          headingLevel="h2"
          icon={<FolderKey className="w-5 h-5" />}
          title={t("noEstatesTitle")}
          description={t("noEstatesDescription")}
        />
      ) : (
        <>
          {/* Associated Estates & Assigned Assets */}
          <div className="space-y-4">
            {estates.map((est) => (
              <Card key={est.estateId} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold">{est.estateName}</h2>
                      <Badge
                        tone={est.membershipStatus === "accepted" ? "emerald" : "amber"}
                      >
                        {localizeStatus(est.membershipStatus, t)}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t("owner")}: {est.ownerName} • {t("yourRelationship")}: {est.relationship}
                    </p>
                  </div>
                  <Badge tone="zinc">
                    {t("estateState")}: {localizeStatus(est.estateStatus, t)}
                  </Badge>
                </div>

                {est.assignedAssets.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t("noAssignedAssets")}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {est.assignedAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className={`rounded-lg border p-3.5 space-y-2 ${
                          asset.is_released
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : "border-[var(--border)] bg-[var(--surface-muted)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{asset.name}</p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              {ASSET_CATEGORY_LABELS[asset.category]} • {t("permission")}:{" "}
                              {localizePermission(asset.permission_level, t)}
                            </p>
                          </div>
                          {asset.is_released ? (
                            <Badge tone="emerald">{t("released")}</Badge>
                          ) : (
                            <Badge tone="zinc">
                              <Lock className="w-3 h-3" /> {t("locked")}
                            </Badge>
                          )}
                        </div>

                        {asset.is_released ? (
                          <div className="space-y-2 pt-1 text-xs">
                            <p className="text-[var(--text-secondary)]">
                              {asset.institution_name} • {asset.masked_reference}
                            </p>
                            <p>{asset.description}</p>
                            <p className="text-[11px] text-emerald-400">
                              {t("accessExpires")}: {formatDateTime(asset.grant_expires_at)}
                            </p>
                            {asset.files.map((f) => (
                              <div
                                key={f.id}
                                className="flex items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface)] p-2"
                              >
                                <span className="truncate font-mono">
                                  {f.sanitized_filename} ({formatBytes(f.file_size_bytes)})
                                </span>
                                <div className="flex gap-1.5 shrink-0">
                                  {f.preview_safe &&
                                    asset.permission_level !== "download" && (
                                      <a
                                        href={`/api/vault/files/${f.id}?mode=preview`}
                                        target="_blank"
                                      >
                                        <Button size="sm" variant="secondary" aria-label={`${t("previewRecord")} ${f.sanitized_filename}`}>
                                          <Eye className="w-3.5 h-3.5" />
                                        </Button>
                                      </a>
                                    )}
                                  {asset.permission_level !== "view" && (
                                    <a href={`/api/vault/files/${f.id}?mode=download`}>
                                      <Button size="sm" aria-label={`${t("downloadRecord")} ${f.sanitized_filename}`}>
                                        <Download className="w-3.5 h-3.5" />
                                      </Button>
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[var(--text-secondary)]">
                            {t("privateUntilVerified")}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {est.releasedMessages.length > 0 && (
                  <div className="border-t border-[var(--border)] pt-3 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <FileHeart className="w-4 h-4" />
                      {t("releasedMessages")}
                    </p>
                    {est.releasedMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg border border-emerald-500/30 bg-[var(--surface-muted)] p-3.5 space-y-1.5"
                      >
                        <p className="text-sm font-semibold">{msg.title}</p>
                        <p className="text-xs whitespace-pre-wrap leading-relaxed">
                          {msg.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>

          {/* Submit Emergency Access Request */}
          {activeEstate && activeEstate.assignedAssets.length > 0 && (
            <Card>
              <form onSubmit={handleSubmitRequest} className="space-y-4">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  {t("submitEmergencyRequest")}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="reqEstate">{t("estate")}</FieldLabel>
                    <Select
                      id="reqEstate"
                      value={selectedEstateId}
                      onChange={(e) => {
                        const eid = e.target.value;
                        setSelectedEstateId(eid);
                        const match = estates.find((x) => x.estateId === eid);
                        setSelectedAssetIds(
                          match?.assignedAssets.map((a) => a.id) ?? []
                        );
                      }}
                    >
                      {estates
                        .filter((e) => e.membershipStatus === "accepted")
                        .map((e) => (
                          <option key={e.estateId} value={e.estateId}>
                            {e.estateName}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="reqReason">{t("emergencyReason")}</FieldLabel>
                    <Select
                      id="reqReason"
                      value={reason}
                      onChange={(e) =>
                        setReason(
                          e.target.value as
                            | "deceased"
                            | "incapacitated"
                            | "medical_emergency"
                            | "other"
                        )
                      }
                    >
                      <option value="incapacitated">{t("ownerIncapacitated")}</option>
                      <option value="medical_emergency">{t("medicalEmergency")}</option>
                      <option value="deceased">{t("ownerDeceased")}</option>
                      <option value="other">{t("otherEmergency")}</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <fieldset>
                  <legend className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">{t("requestedRecords")}</legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeEstate.assignedAssets.map((a) => {
                      const checked = selectedAssetIds.includes(a.id);
                      return (
                        <label
                          key={a.id}
                          className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedAssetIds((prev) =>
                                e.target.checked
                                  ? [...prev, a.id]
                                  : prev.filter((x) => x !== a.id)
                              )
                            }
                            className="accent-emerald-500"
                          />
                          <span>{a.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  </fieldset>
                </div>

                <div>
                  <FieldLabel htmlFor="reqExp">{t("supportingExplanation")}</FieldLabel>
                  <Textarea
                    id="reqExp"
                    required
                    rows={3}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder={t("explanationPlaceholder")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <FieldLabel htmlFor="evType">{t("supportingEvidenceType")}</FieldLabel>
                    <Select
                      id="evType"
                      value={evidenceType}
                      onChange={(e) => setEvidenceType(e.target.value)}
                    >
                      <option value="medical_record">{t("medicalDocumentation")}</option>
                      <option value="death_certificate">{t("deathCertificate")}</option>
                      <option value="legal_affidavit">{t("legalAffidavit")}</option>
                      <option value="other">{t("otherSupportingRecord")}</option>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="evFile">
                      {t("uploadEvidence")}
                    </FieldLabel>
                    <input
                      id="evFile"
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.txt"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                      className="text-xs text-[var(--text-secondary)] block w-full"
                    />
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{t("uploadFormats")}</p>
                  </div>
                </div>

                <p className="text-[11px] text-[var(--text-secondary)]">
                  {t("privacyEvidenceNote")}
                </p>

                <Button type="submit" disabled={submitting}>
                  <Upload className="w-4 h-4" />
                  {submitting ? t("submittingRequest") : t("submitRequest")}
                </Button>
              </form>
            </Card>
          )}

          {/* Request Tracking */}
          {requests.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-semibold">{t("myEmergencyRequests")}</h2>
              <div className="space-y-3">
                {requests.map((r) => {
                  const approvals = r.votes.filter((v) => v.decision === "approve").length;
                  return (
                    <div
                      key={r.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{r.estateName}</span>
                          <Badge
                            tone={
                              r.status === "access_granted"
                                ? "emerald"
                                : r.status === "cancelled" || r.status === "rejected"
                                  ? "rose"
                                  : "amber"
                            }
                          >
                            {localizeStatus(r.status, t)}
                          </Badge>
                        </div>
                        <span>
                          {t("approvals")}: {approvals}/{r.required_approvals_snapshot}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{r.explanation}</p>
                      {r.status === "approved" && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="flex items-center gap-1">
                            <span>{t("waitingPeriodEnds")}:</span> {formatDateTime(r.waiting_period_ends_at)}
                          </span>
                          <Button size="sm" onClick={() => finalizeRelease(r.id)}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {t("claimReleasedAccess")}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
