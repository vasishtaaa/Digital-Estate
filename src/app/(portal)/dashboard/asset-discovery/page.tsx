"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileSearch, ShieldCheck, Upload } from "lucide-react";
import {
  Button,
  Card,
  FieldLabel,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { extractAssetDiscoveryCandidate } from "@/lib/services/feature-templates";
import { ASSET_CATEGORY_LABELS, type AssetCategory } from "@/types/database";

export default function AssetDiscoveryPage() {
  const router = useRouter();
  const [estateId, setEstateId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [reference, setReference] = useState("");
  const [category, setCategory] = useState<AssetCategory>("other");
  const [hasCandidate, setHasCandidate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/vault/assets")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load estate.");
        if (!cancelled) setEstateId(data.estate.id);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load estate.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyCandidate = (candidate: ReturnType<typeof extractAssetDiscoveryCandidate>) => {
    setInstitution(candidate.institutionName);
    setReference(candidate.maskedReference);
    setCategory(candidate.category);
    if (candidate.institutionName) {
      setName((current) =>
        current || `${candidate.institutionName} ${ASSET_CATEGORY_LABELS[candidate.category]}`
      );
    }
    setHasCandidate(true);
    setNotice(
      candidate.institutionName || candidate.maskedReference
        ? "Found possible values. Review and correct every field before saving."
        : "No matching values found. You can enter the details manually."
    );
  };

  const extractPastedText = () => {
    setError(null);
    applyCandidate(extractAssetDiscoveryCandidate(sourceText));
  };

  const extractPdf = async () => {
    if (!selectedPdf) return;
    setExtracting(true);
    setError(null);
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("file", selectedPdf);
      const response = await fetch("/api/asset-discovery", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not extract this PDF.");
      applyCandidate(data.candidate);
      if (data.truncated) {
        setNotice("Only the first 20 pages or 250,000 characters were scanned. Verify the extracted values.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not extract this PDF.");
    } finally {
      setExtracting(false);
    }
  };

  const saveConfirmedAsset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!estateId || !hasCandidate) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/vault/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estateId,
          name,
          category,
          institutionName: institution,
          maskedReference: reference,
          estimatedValue: null,
          currency: "INR",
          description: "Discovered from a user-provided statement. Verify details with the issuer.",
          accessConditions: "Release only after authorized emergency verification.",
          sensitivityLevel: "high",
          isEssential: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save this asset.");
      router.push(`/dashboard/vault/${data.asset.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this asset.");
      setSaving(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Asset Discovery Assistant</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Extract likely institution, asset type, and a masked reference from a
          statement or email. Nothing enters your inventory until you confirm it.
        </p>
      </div>

      <Card className="flex items-start gap-3 border-emerald-500/30 bg-emerald-500/5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" />
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          Extraction uses local text rules; there is no LLM transmission. Pasted
          text stays in this browser. PDF text is processed by this app and is
          not stored. Full reference values are masked before review.
        </p>
      </Card>

      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}

      <Card className="space-y-4">
        <div>
          <FieldLabel htmlFor="source-text">Paste statement text or an email</FieldLabel>
          <Textarea
            id="source-text"
            rows={8}
            maxLength={250000}
            value={sourceText}
            onChange={(event) => setSourceText(event.target.value)}
            placeholder="Paste text from a policy statement, bank notice, or account email."
          />
        </div>
        <Button type="button" variant="secondary" onClick={extractPastedText} disabled={!sourceText.trim()}>
          <FileSearch className="size-4" /> Extract from pasted text
        </Button>

        <div className="border-t border-[var(--border)] pt-4">
          <FieldLabel htmlFor="statement-pdf">Or upload a text-based PDF statement (max 20 MB)</FieldLabel>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Input
              id="statement-pdf"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setSelectedPdf(event.target.files?.[0] ?? null)}
            />
            <Button type="button" variant="secondary" onClick={() => void extractPdf()} disabled={!selectedPdf || extracting}>
              <Upload className="size-4" /> {extracting ? "Extracting..." : "Extract PDF"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Scanned-image PDFs may not contain extractable text.
          </p>
        </div>
      </Card>

      {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}

      {hasCandidate && (
        <Card>
          <form onSubmit={saveConfirmedAsset} className="space-y-4">
            <h2 className="font-semibold">Review and confirm before saving</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="asset-name">Inventory name</FieldLabel>
                <Input id="asset-name" required minLength={2} maxLength={140} value={name} onChange={(event) => setName(event.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="asset-category">Detected asset type</FieldLabel>
                <Select id="asset-category" value={category} onChange={(event) => setCategory(event.target.value as AssetCategory)}>
                  {Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="institution">Institution</FieldLabel>
                <Input id="institution" maxLength={160} value={institution} onChange={(event) => setInstitution(event.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="reference">Masked reference number</FieldLabel>
                <Input id="reference" maxLength={80} value={reference} onChange={(event) => setReference(event.target.value)} />
              </div>
            </div>
            <Button type="submit" disabled={saving || !estateId}>
              {saving ? "Saving..." : "Confirm and save to inventory"}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
