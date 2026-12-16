"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Eye,
  FileLock2,
  Save,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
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
import { ASSET_CATEGORY_LABELS, type Asset, type AssetFile } from "@/types/database";
import { formatBytes, formatDateTime } from "@/lib/utils";
import { useAccessibility } from "@/components/providers/accessibility-provider";

export default function AssetDetailsPage() {
  const { t } = useAccessibility();
  const params = useParams<{ assetId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [files, setFiles] = useState<AssetFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<AssetFile | null>(null);

  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [maskedRef, setMaskedRef] = useState("");
  const [description, setDescription] = useState("");
  const [conditions, setConditions] = useState("");
  const [nomineeName, setNomineeName] = useState("");
  const [canManageNominee, setCanManageNominee] = useState(false);
  const [nomineeError, setNomineeError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/vault/assets/${params.assetId}`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setAsset(data.asset);
          setFiles(data.files || []);
          setName(data.asset.name || "");
          setInstitution(data.asset.institution_name || "");
          setMaskedRef(data.asset.masked_reference || "");
          setDescription(data.asset.description || "");
          setConditions(data.asset.access_conditions || "");
          try {
            const nomineeResponse = await fetch("/api/estate-features?recordType=nominee");
            const nomineeData = await nomineeResponse.json();
            if (!nomineeResponse.ok) {
              throw new Error(nomineeData.error ?? t("institutionNomineeLoadFailed"));
            }
            const nomineeRecord = nomineeData.records.find(
              (record: { record_key: string; payload: { nomineeName?: string } }) =>
                record.record_key === data.asset.id
            );
            setNomineeName(nomineeRecord?.payload.nomineeName ?? "");
            setCanManageNominee(true);
            setNomineeError(null);
          } catch (cause) {
            setCanManageNominee(false);
            setNomineeError(
              cause instanceof Error ? cause.message : t("institutionNomineeLoadFailed")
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
  }, [params.assetId, reloadKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/vault/assets/${params.assetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          institutionName: institution,
          maskedReference: maskedRef,
          description,
          accessConditions: conditions,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? t("assetUpdateFailed"));
      }
      if (canManageNominee && asset) {
        const nomineeResponse = await fetch("/api/estate-features", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            estateId: asset.estate_id,
            recordType: "nominee",
            recordKey: params.assetId,
            payload: { nomineeName },
          }),
        });
        const nomineeData = await nomineeResponse.json();
        if (!nomineeResponse.ok) {
          throw new Error(`${t("assetSavedNomineeNotUpdated")}: ${nomineeData.error ?? t("requestFailed")}`);
        }
      }
      toast({ kind: "success", title: t("assetUpdated") });
      await load();
    } catch (cause) {
      toast({
        kind: "error",
        title: t("updateFailed"),
        description: cause instanceof Error ? cause.message : t("assetSaveFailed"),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/vault/assets/${params.assetId}/files`, {
      method: "POST",
      body: fd,
    });
    setUploading(false);
    if (res.ok) {
      toast({ kind: "success", title: t("fileEncryptedUploaded") });
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ kind: "error", title: t("uploadRejected"), description: err.error });
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    const res = await fetch(`/api/vault/files/${fileId}`, { method: "DELETE" });
    if (res.ok) {
      toast({ kind: "success", title: t("encryptedFileRemoved") });
      await load();
    }
  };

  const handleDeleteAsset = async () => {
    if (!confirm(t("confirmDeleteAsset"))) return;
    const res = await fetch(`/api/vault/assets/${params.assetId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast({ kind: "success", title: t("assetSecurelyDeleted") });
      router.push("/dashboard/vault");
    }
  };

  if (loading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (!asset) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">{t("assetNotFoundUnauthorized")}</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/dashboard/vault"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("backToDigitalVault")}
        </Link>
        <Button variant="danger" size="sm" onClick={handleDeleteAsset}>
          <Trash2 className="w-4 h-4" />
          {t("secureDeleteAsset")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{asset.name}</h1>
        <Badge tone="emerald">{ASSET_CATEGORY_LABELS[asset.category]}</Badge>
        <Badge tone="zinc">AES-256-GCM</Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <form onSubmit={handleSave} className="space-y-4">
            <h2 className="text-base font-semibold">{t("assetMetadata")}</h2>
            <div>
              <FieldLabel htmlFor="name">{t("assetName")}</FieldLabel>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="institution">{t("institution")}</FieldLabel>
                <Input
                  id="institution"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="maskedRef">{t("maskedReference")}</FieldLabel>
                <Input
                  id="maskedRef"
                  value={maskedRef}
                  onChange={(e) => setMaskedRef(e.target.value)}
                />
              </div>
            </div>
            {canManageNominee && (
              <div>
                <FieldLabel htmlFor="registered-nominee">
                  {t("registeredInstitutionNominee")}
                </FieldLabel>
                <Input
                  id="registered-nominee"
                  maxLength={200}
                  value={nomineeName}
                  onChange={(event) => setNomineeName(event.target.value)}
                  placeholder={t("institutionNomineePlaceholder")}
                />
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {t("institutionNomineeHelp")}
                </p>
              </div>
            )}
            {nomineeError && (
              <p role="status" className="text-xs text-amber-500">{nomineeError}</p>
            )}
            <div>
              <FieldLabel htmlFor="description">{t("description")}</FieldLabel>
              <Textarea
                id="description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="conditions">{t("accessConditions")}</FieldLabel>
              <Input
                id="conditions"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[var(--text-secondary)]">
                {t("created")} {formatDateTime(asset.created_at)}
              </span>
              <Button type="submit" disabled={saving}>
                <Save className="w-4 h-4" />
                {saving ? t("saving") : t("saveChanges")}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <FileLock2 className="w-4 h-4 text-emerald-500" />
              {t("encryptedFiles")}
            </h2>
            <label className="cursor-pointer">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 text-zinc-950 px-3 py-1.5 text-xs font-medium hover:bg-emerald-400">
                <UploadCloud className="w-3.5 h-3.5" />
                {uploading ? t("uploading") : t("upload")}
              </span>
              <input
                type="file"
                className="hidden"
                aria-label={t("uploadEncryptedFile")}
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.md,.json,.docx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUpload(f);
                }}
              />
            </label>
          </div>

          {files.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              {t("noEncryptedDocuments")}
            </p>
          ) : (
            <div className="space-y-2.5">
              {files.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {f.sanitized_filename}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {formatBytes(f.file_size_bytes)} • {f.encryption_alg}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteFile(f.id)}
                      className="text-[var(--text-secondary)] hover:text-rose-400"
                      aria-label={t("deleteEncryptedFile")}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    {f.preview_safe && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setPreviewFile(f)}
                      >
                        <Eye className="w-3.5 h-3.5" /> {t("preview")}
                      </Button>
                    )}
                    <a
                      href={`/api/vault/files/${f.id}?mode=download`}
                      className="flex-1"
                    >
                      <Button size="sm" variant="outline" className="w-full">
                        <Download className="w-3.5 h-3.5" /> {t("download")}
                      </Button>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Sandboxed safe document preview modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="de-card w-full max-w-4xl h-[80vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
              <div>
                <p className="text-sm font-medium">{previewFile.sanitized_filename}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {t("sandboxedPreviewCacheDisabled")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="h-8 w-8 rounded-lg border border-[var(--border)] flex items-center justify-center"
                aria-label={t("closePreview")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-zinc-950">
              <iframe
                src={`/api/vault/files/${previewFile.id}?mode=preview`}
                title={previewFile.sanitized_filename}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
