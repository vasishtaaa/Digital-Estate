"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldAlert, UploadCloud } from "lucide-react";
import {
  Button,
  Card,
  FieldLabel,
  Input,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { ASSET_CATEGORY_LABELS, type AssetCategory } from "@/types/database";

export default function AddNewAssetPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [estateId, setEstateId] = useState<string>("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<AssetCategory>("insurance_policy");
  const [institutionName, setInstitutionName] = useState("");
  const [maskedReference, setMaskedReference] = useState("");
  const [estimatedValue, setEstimatedValue] = useState("");
  const [description, setDescription] = useState("");
  const [accessConditions, setAccessConditions] = useState(
    "Release only after independent multi-person verification and waiting period completion."
  );
  const [sensitivityLevel, setSensitivityLevel] = useState<"standard" | "high" | "critical">("high");
  const [isEssential, setIsEssential] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/vault/assets")
      .then((r) => r.json())
      .then((d) => {
        if (d.estate?.id) setEstateId(d.estate.id);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!estateId) return;
    setSaving(true);
    setError(null);

    const res = await fetch("/api/vault/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estateId,
        name,
        category,
        institutionName,
        maskedReference,
        estimatedValue: estimatedValue ? Number(estimatedValue) : null,
        currency: "USD",
        description,
        accessConditions,
        sensitivityLevel,
        isEssential,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSaving(false);
      setError(data.error || "Failed to create asset.");
      return;
    }

    const assetId = data.asset.id;

    if (selectedFile) {
      const fd = new FormData();
      fd.append("file", selectedFile);
      const upRes = await fetch(`/api/vault/assets/${assetId}/files`, {
        method: "POST",
        body: fd,
      });
      if (!upRes.ok) {
        const upErr = await upRes.json().catch(() => ({}));
        setSaving(false);
        toast({
          kind: "error",
          title: "Asset created, but file upload rejected",
          description: upErr.error,
        });
        router.push(`/dashboard/vault/${assetId}`);
        return;
      }
    }

    setSaving(false);
    toast({
      kind: "success",
      title: "Asset encrypted & stored",
      description: selectedFile
        ? "Document encrypted with AES-256-GCM."
        : "Asset record saved to your vault.",
    });
    router.push(`/dashboard/vault/${assetId}`);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        href="/dashboard/vault"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Digital Vault
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add New Vault Asset</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Document an asset and optionally attach an AES-256-GCM encrypted file.
        </p>
      </div>

      <Card className="border-amber-500/30 bg-amber-500/5 flex items-start gap-3 text-xs">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p className="text-[var(--text-secondary)] leading-relaxed">
          <strong className="text-[var(--text-primary)]">Security Reminder:</strong> Do
          not enter banking passwords, ATM PINs, OTPs, or cryptocurrency seed phrases. Automatic checks can miss credentials.
          Use masked identifiers (e.g., <code>POL-****-8841</code>) and institutional
          instructions.
        </p>
      </Card>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="name">Asset Name</FieldLabel>
              <Input
                id="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Term Life Insurance Policy"
              />
            </div>
            <div>
              <FieldLabel htmlFor="category">Category</FieldLabel>
              <Select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value as AssetCategory)}
              >
                {Object.entries(ASSET_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel htmlFor="institution">Institution / Issuer</FieldLabel>
              <Input
                id="institution"
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                placeholder="e.g., Horizon Mutual"
              />
            </div>
            <div>
              <FieldLabel htmlFor="maskedRef">Masked Reference Number</FieldLabel>
              <Input
                id="maskedRef"
                value={maskedReference}
                onChange={(e) => setMaskedReference(e.target.value)}
                placeholder="e.g., POL-****-4419"
              />
            </div>
            <div>
              <FieldLabel htmlFor="estimatedValue">Estimated Value (USD)</FieldLabel>
              <Input
                id="estimatedValue"
                type="number"
                min={0}
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(e.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="description">Description &amp; Location Notes</FieldLabel>
            <Textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain where originals are stored, claim contacts, or recovery procedures..."
            />
          </div>

          <div>
            <FieldLabel htmlFor="conditions">Conditional Access Rules</FieldLabel>
            <Input
              id="conditions"
              required
              value={accessConditions}
              onChange={(e) => setAccessConditions(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="sensitivity">Sensitivity Level</FieldLabel>
              <Select
                id="sensitivity"
                value={sensitivityLevel}
                onChange={(e) =>
                  setSensitivityLevel(e.target.value as "standard" | "high" | "critical")
                }
              >
                <option value="standard">Standard</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </Select>
            </div>
            <div className="flex items-center gap-2.5 pt-6">
              <input
                id="isEssential"
                type="checkbox"
                checked={isEssential}
                onChange={(e) => setIsEssential(e.target.checked)}
                className="rounded border-[var(--border)] accent-emerald-500"
              />
              <label htmlFor="isEssential" className="text-sm text-[var(--text-primary)]">
                Count toward Estate Readiness essential assets
              </label>
            </div>
          </div>

          {/* Drag-and-drop encrypted upload */}
          <div>
            <FieldLabel>Encrypted Document Attachment (Optional, max 20 MB)</FieldLabel>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) setSelectedFile(f);
              }}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? "border-emerald-500 bg-emerald-500/10"
                  : "border-[var(--border)] bg-[var(--surface-muted)]"
              }`}
            >
              <UploadCloud className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-medium">
                {selectedFile
                  ? `Selected: ${selectedFile.name} (${Math.ceil(selectedFile.size / 1024)} KB)`
                  : "Drag & drop PDF, PNG, JPG, TXT, CSV, or DOCX here"}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Validated by file signature and encrypted with AES-256-GCM before saving.
              </p>
              <label className="inline-block mt-3">
                <span className="cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-zinc-500/10">
                  Browse File
                </span>
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.md,.json,.docx"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Link href="/dashboard/vault">
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </Link>
            <Button type="submit" disabled={saving || !estateId}>
              {saving ? "Encrypting & Saving..." : "Save Encrypted Asset"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
