"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import s from "../vault.module.css";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { StatusPill } from "@/components/ui/status-pill";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { buttonVariants } from "@/components/ui/button";
import { ASSET_CATEGORY_LABELS, type Asset, type AssetFile, type AssetPermission, type Beneficiary } from "@/types/database";
import { formatBytes, formatDateTime } from "@/lib/utils";

export default function AssetDetailsPage() {
  const params = useParams<{ assetId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [files, setFiles] = useState<AssetFile[]>([]);
  const [permissions, setPermissions] = useState<AssetPermission[]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [previewFile, setPreviewFile] = useState<AssetFile | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);

  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [maskedRef, setMaskedRef] = useState("");
  const [description, setDescription] = useState("");
  const [conditions, setConditions] = useState("");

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
          setPermissions((data.permissions ?? []).filter((permission: AssetPermission) => !permission.revoked_at));
          setName(data.asset.name || "");
          setInstitution(data.asset.institution_name || "");
          setMaskedRef(data.asset.masked_reference || "");
          setDescription(data.asset.description || "");
          setConditions(data.asset.access_conditions || "");
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    fetch("/api/beneficiaries").then(async (response) => {
      if (!response.ok) return;
      const data: { beneficiaries?: Beneficiary[] } = await response.json();
      if (!cancelled) setPeople(Object.fromEntries((data.beneficiaries ?? []).map((person) => [person.id, person.full_name])));
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [params.assetId, reloadKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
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
    setSaving(false);
    if (res.ok) {
      toast({ kind: "success", title: "Asset updated" });
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ kind: "error", title: "Update failed", description: err.error });
    }
  };

  const handleUpload = async (file: File) => {
    if (uploading) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/vault/assets/${params.assetId}/files`, {
      method: "POST",
      body: fd,
    }).catch(() => null);
    setUploading(false);
    if (res?.ok) {
      toast({ kind: "success", title: "File encrypted & uploaded" });
      await load();
    } else {
      const err = await res?.json().catch(() => ({}));
      toast({ kind: "error", title: "Could not upload file", description: err?.error || "Check your connection and try again." });
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    const res = await fetch(`/api/vault/files/${fileId}`, { method: "DELETE" });
    if (!res.ok) throw new Error();
    toast({ kind: "success", title: "Encrypted file permanently removed" });
    await load();
  };

  const handleDeleteAsset = async () => {
    const res = await fetch(`/api/vault/assets/${params.assetId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error();
    toast({ kind: "success", title: "Asset securely deleted" });
    router.push("/dashboard/vault");
  };

  if (loading) {
    return <RouteLoader />;
  }

  if (!asset) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">Asset not found or unauthorized.</p>
      </Card>
    );
  }

  return (
    <div className={s.editor + " space-y-6"}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/dashboard/vault"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Digital Vault
        </Link>
        <ConfirmedAction
          trigger={<Button type="button" variant="danger" size="sm"><Trash2 aria-hidden className="size-4" />Secure Delete Asset</Button>}
          heading={`Permanently delete ${asset.name}?`}
          consequence="The asset and its encrypted files will be permanently removed."
          confirmLabel="Delete asset" typedValue={asset.name} onConfirm={handleDeleteAsset}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="w-full">{asset.name}</h1>
        <Badge tone="emerald">{ASSET_CATEGORY_LABELS[asset.category]}</Badge>
        <Badge tone="zinc">AES-256-GCM</Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="min-w-0 lg:col-span-2 self-start">
          <form onSubmit={handleSave} className="space-y-4">
            <h2 className="text-base font-semibold">Asset details</h2>
            <div>
              <FieldLabel htmlFor="name">Asset Name</FieldLabel>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="institution">Institution</FieldLabel>
                <Input
                  id="institution"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="maskedRef">Masked Reference</FieldLabel>
                <Input
                  id="maskedRef"
                  value={maskedRef}
                  onChange={(e) => setMaskedRef(e.target.value)}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="conditions">Access Conditions</FieldLabel>
              <Input
                id="conditions"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[var(--text-secondary)]">
                Created {formatDateTime(asset.created_at)}
              </span>
              <Button type="submit" disabled={saving}>
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </Card>

        <div className="min-w-0 space-y-4">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <FileLock2 className="w-4 h-4 text-accent" />
              Encrypted Files
            </h2>
          </div>
          <div role="group" aria-label="Upload an encrypted file" className={`space-y-2 rounded-lg border border-dashed p-3 ${dragActive ? "border-accent bg-accent-soft" : "border-line-strong"}`}
            onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              const file = event.dataTransfer.files[0];
              if (file) void handleUpload(file);
            }}>
            <label className="space-y-2">
              <span className="flex items-center gap-1.5 text-sm font-medium"><UploadCloud aria-hidden className="size-4" />Choose a file or drop it here</span><span className="block text-sm text-ink-muted">Demo only · Use a fictional document.</span>
              <input
                type="file"
                disabled={uploading}
                className="w-full rounded-md text-sm file:mr-2 file:rounded-md file:border file:border-line-strong file:bg-surface-muted file:px-2 file:py-1.5 file:text-ink"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.md,.json,.docx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUpload(f);
                }}
              />
            </label>
            {uploading && <p role="status" className="text-sm text-ink-muted">Uploading and encrypting file…</p>}
          </div>

          {files.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              No encrypted documents attached yet.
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
                    <ConfirmedAction trigger={<Button type="button" variant="ghost" size="icon" aria-label="Delete encrypted file"><Trash2 aria-hidden className="size-4 text-danger" /></Button>}
                      heading={`Delete ${f.sanitized_filename}?`} consequence="This encrypted attachment will be permanently removed."
                      confirmLabel="Delete file" onConfirm={() => handleDeleteFile(f.id)} />
                  </div>
                  <div className="flex gap-2">
                    {f.preview_safe && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={(event) => { previewTrigger.current = event.currentTarget; setPreviewFile(f); }}
                      >
                        <Eye className="w-3.5 h-3.5" /> Preview
                      </Button>
                    )}
                    <a
                      href={`/api/vault/files/${f.id}?mode=download`}
                      className={`${buttonVariants({ size: "sm", variant: "outline" })} flex-1`}
                    >
                      <Download aria-hidden className="size-3.5" /> Download
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="space-y-3">
          <h2 className="font-sans text-xl font-semibold">Who can open this</h2>
          <p className="text-sm text-ink-muted">Assigned access starts once a valid grant is issued.</p>
          {permissions.length ? <ul className="divide-y divide-line">
            {permissions.map((permission) => <li key={permission.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{people[permission.beneficiary_id] ?? "Assigned beneficiary"}</span>
              <StatusPill tone="sky">{permission.permission_level.replaceAll("_", " ")}</StatusPill>
            </li>)}
          </ul> : <p className="text-sm text-ink-muted">No beneficiary assignments yet.</p>}
          <Link href="/dashboard/beneficiaries" className="text-sm text-accent underline">Manage assignments</Link>
        </Card>
        </div>
      </div>

      <Dialog open={Boolean(previewFile)} onOpenChange={(open) => { if (!open) setPreviewFile(null); }}>
        {previewFile && <DialogContent heading={previewFile.sanitized_filename} description="Secure file preview."
          className="max-w-4xl"
          onCloseAutoFocus={(event) => { event.preventDefault(); previewTrigger.current?.focus(); }}>
              <iframe
                src={`/api/vault/files/${previewFile.id}?mode=preview`}
                title={previewFile.sanitized_filename}
                className="h-[65dvh] w-full rounded-lg border border-line"
              />
        </DialogContent>}
      </Dialog>
    </div>
  );
}
