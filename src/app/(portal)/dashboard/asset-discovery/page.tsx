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
import { useAccessibility } from "@/components/providers/accessibility-provider";

export default function AssetDiscoveryPage() {
  const router = useRouter();
  const { t } = useAccessibility();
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
        if (!response.ok) throw new Error(data.error ?? t("estateLoadFailed"));
        if (!cancelled) setEstateId(data.estate.id);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : t("estateLoadFailed"));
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
        ? t("discoveryValuesFound")
        : t("discoveryNoValuesFound")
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
      if (!response.ok) throw new Error(data.error ?? t("pdfExtractFailed"));
      applyCandidate(data.candidate);
      if (data.truncated) {
        setNotice(t("pdfScanLimitNotice"));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("pdfExtractFailed"));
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
      if (!response.ok) throw new Error(data.error ?? t("assetSaveFailed"));
      router.push(`/dashboard/vault/${data.asset.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("assetSaveFailed"));
      setSaving(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("assetDiscoveryAssistant")}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {t("assetDiscoveryDescription")}
        </p>
      </div>

      <Card className="flex items-start gap-3 border-emerald-500/30 bg-emerald-500/5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" />
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {t("assetDiscoveryPrivacyNotice")}
        </p>
      </Card>

      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}

      <Card className="space-y-4">
        <div>
          <FieldLabel htmlFor="source-text">{t("pasteStatementText")}</FieldLabel>
          <Textarea
            id="source-text"
            rows={8}
            maxLength={250000}
            value={sourceText}
            onChange={(event) => setSourceText(event.target.value)}
            placeholder={t("pasteStatementPlaceholder")}
          />
        </div>
        <Button type="button" variant="secondary" onClick={extractPastedText} disabled={!sourceText.trim()}>
          <FileSearch className="size-4" /> {t("extractPastedText")}
        </Button>

        <div className="border-t border-[var(--border)] pt-4">
          <FieldLabel htmlFor="statement-pdf">{t("uploadPdfStatement")}</FieldLabel>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Input
              id="statement-pdf"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setSelectedPdf(event.target.files?.[0] ?? null)}
            />
            <Button type="button" variant="secondary" onClick={() => void extractPdf()} disabled={!selectedPdf || extracting}>
              <Upload className="size-4" /> {extracting ? t("extracting") : t("extractPdf")}
            </Button>
          </div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            {t("scannedPdfNotice")}
          </p>
        </div>
      </Card>

      {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}

      {hasCandidate && (
        <Card>
          <form onSubmit={saveConfirmedAsset} className="space-y-4">
            <h2 className="font-semibold">{t("reviewConfirmBeforeSaving")}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="asset-name">{t("inventoryName")}</FieldLabel>
                <Input id="asset-name" required minLength={2} maxLength={140} value={name} onChange={(event) => setName(event.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="asset-category">{t("detectedAssetType")}</FieldLabel>
                <Select id="asset-category" value={category} onChange={(event) => setCategory(event.target.value as AssetCategory)}>
                  {Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="institution">{t("institution")}</FieldLabel>
                <Input id="institution" maxLength={160} value={institution} onChange={(event) => setInstitution(event.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="reference">{t("maskedReferenceNumber")}</FieldLabel>
                <Input id="reference" maxLength={80} value={reference} onChange={(event) => setReference(event.target.value)} />
              </div>
            </div>
            <Button type="submit" disabled={saving || !estateId}>
              {saving ? t("saving") : t("confirmSaveInventory")}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
