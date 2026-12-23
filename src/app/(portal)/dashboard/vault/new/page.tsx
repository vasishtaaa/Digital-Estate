"use client";

import s from "../vault.module.css";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UploadCloud } from "lucide-react";
import {
  Button,
  Card,
  FieldLabel,
  Input,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Stepper } from "@/components/ui/stepper";
import { ASSET_CATEGORY_LABELS, type AssetCategory } from "@/types/database";

const steps = [{ id: "basics", label: "Basics" }, { id: "access", label: "Access" }, { id: "review", label: "Review" }];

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
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  function goTo(next: number) {
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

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
    if (step < 2) { goTo(step + 1); return; }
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
    }).catch(() => null);

    if (!res) {
      setSaving(false);
      setError("Couldn’t reach the vault. Check your connection and try again.");
      return;
    }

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
      }).catch(() => null);
      if (!upRes?.ok) {
        const upErr = await upRes?.json().catch(() => ({}));
        setSaving(false);
        toast({
          kind: "error",
          title: "Asset created, but file upload rejected",
          description: upErr?.error || "Open the asset to attach the file again.",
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
    <div className={s.editor + " space-y-6"}>
      <Link
        href="/dashboard/vault"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Digital Vault
      </Link>

      <div className={s.compose}>
        <aside className="space-y-5">
          <div>
            <h1>Add New Vault Asset</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Start with the details your family will need. You can attach a file at the review step.
            </p>
          </div>

          <Callout tone="warning" heading="Keep credentials in a password manager">
            Record where to find the credentials. Use masked references such as <code>POL-****-8841</code>.
          </Callout>

          <Stepper className="grid-cols-3" aria-label="Asset setup steps" steps={steps} current={step} />
        </aside>
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Callout tone="danger" role="alert">
                {error}
              </Callout>
            )}

            <h2 ref={heading} tabIndex={-1} className="font-sans text-2xl">{steps[step].label}</h2>
            <fieldset hidden={step !== 0} className="space-y-4" disabled={step !== 0}>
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
                <Select value={category} onValueChange={value => setCategory(value as AssetCategory)}>
                  <SelectTrigger id="category"><SelectValue>{ASSET_CATEGORY_LABELS[category]}</SelectValue></SelectTrigger>
                  <SelectContent className="de-glass">
                    {Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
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

            </fieldset>
            <fieldset hidden={step !== 1} className="space-y-4" disabled={step !== 1}>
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
                <Select value={sensitivityLevel} onValueChange={value => setSensitivityLevel(value as typeof sensitivityLevel)}>
                  <SelectTrigger id="sensitivity"><SelectValue /></SelectTrigger>
                  <SelectContent className="de-glass">
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2.5 pt-6">
                <input
                  id="isEssential"
                  type="checkbox"
                  checked={isEssential}
                  onChange={(e) => setIsEssential(e.target.checked)}
                  className="rounded border-[var(--border)] accent-accent"
                />
                <label htmlFor="isEssential" className="text-sm text-[var(--text-primary)]">
                  Count toward Estate Readiness essential assets
                </label>
              </div>
            </div>

            </fieldset>
            <fieldset hidden={step !== 2} className="space-y-4" disabled={step !== 2}>
            <dl className="grid gap-3 rounded-lg bg-surface-muted p-4 text-sm sm:grid-cols-2">
              <div><dt className="text-ink-muted">Asset name</dt><dd className="break-words font-medium">{name}</dd></div>
              <div><dt className="text-ink-muted">Category</dt><dd>{ASSET_CATEGORY_LABELS[category]}</dd></div>
              <div><dt className="text-ink-muted">Access rules</dt><dd className="break-words">{accessConditions}</dd></div>
              <div><dt className="text-ink-muted">Sensitivity</dt><dd className="capitalize">{sensitivityLevel}</dd></div>
            </dl>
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
                    ? "border-accent bg-accent-soft"
                    : "border-[var(--border)] bg-[var(--surface-muted)]"
                }`}
              >
                <UploadCloud className="w-7 h-7 text-accent mx-auto mb-2" />
                <p className="text-sm font-medium">
                  {selectedFile
                    ? `Selected: ${selectedFile.name} (${Math.ceil(selectedFile.size / 1024)} KB)`
                    : "Drag & drop PDF, PNG, JPG, TXT, CSV, or DOCX here"}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Validated by file signature and encrypted with AES-256-GCM before saving.
                </p>
                <label className="mt-3 block text-sm">
                  <span className="sr-only">Choose encrypted attachment</span><span className="block text-ink-muted" aria-hidden>Demo only · Use a fictional document.</span>
                  <input
                    type="file"
                    className="max-w-full rounded-lg text-sm file:mr-2 file:rounded-lg file:border file:border-line-strong file:bg-surface file:px-3 file:py-2 file:text-ink"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.md,.json,.docx"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>
            </fieldset>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {step > 0 ? <Button type="button" variant="secondary" onClick={() => goTo(step - 1)}>Back</Button>
                : <Link href="/dashboard/vault" className={buttonVariants({ variant: "secondary" })}>Cancel</Link>}
              <Button type="submit" loading={saving} disabled={step === 2 && !estateId}>
                {saving ? "Encrypting & Saving..." : step === 2 ? "Save Encrypted Asset" : "Continue"}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
