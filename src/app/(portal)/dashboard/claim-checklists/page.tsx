"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, Select, Skeleton } from "@/components/ui/primitives";
import { CLAIM_CHECKLISTS } from "@/lib/services/feature-templates";
import type { Asset } from "@/types/database";

type ChecklistType = keyof typeof CLAIM_CHECKLISTS;
interface ClaimProgress {
  checklistType: ChecklistType;
  completedIds: string[];
}

function suggestedChecklist(asset: Asset): ChecklistType {
  const search = `${asset.name} ${asset.institution_name}`.toLowerCase();
  if (/\b(epf|epfo|provident fund|uan)\b/.test(search)) return "epf";
  if (asset.category === "insurance_policy") return "insurance";
  return "bank";
}

export default function ClaimChecklistsPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [progress, setProgress] = useState<Record<string, ClaimProgress>>({});
  const [savingAssets, setSavingAssets] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/vault/assets"),
      fetch("/api/estate-features?recordType=claim_progress"),
    ])
      .then(async ([assetsResponse, progressResponse]) => {
        const [assetsData, progressData] = await Promise.all([
          assetsResponse.json(),
          progressResponse.json(),
        ]);
        if (!assetsResponse.ok) throw new Error(assetsData.error ?? "Could not load vault assets.");
        if (!progressResponse.ok) throw new Error(progressData.error ?? "Could not load checklist progress.");
        if (cancelled) return;
        const loadedAssets: Asset[] = assetsData.assets;
        const loadedProgress: Record<string, ClaimProgress> = {};
        for (const record of progressData.records) {
          if (
            typeof record.payload.checklistType === "string" &&
            ["insurance", "bank", "epf"].includes(record.payload.checklistType) &&
            Array.isArray(record.payload.completedIds)
          ) {
            loadedProgress[record.record_key] = record.payload as ClaimProgress;
          }
        }
        for (const asset of loadedAssets) {
          loadedProgress[asset.id] ??= {
            checklistType: suggestedChecklist(asset),
            completedIds: [],
          };
        }
        setAssets(loadedAssets);
        setProgress(loadedProgress);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load claim checklists.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveProgress = async (
    assetId: string,
    checklistType: ChecklistType,
    completedIds: string[]
  ) => {
    const previous = progress[assetId];
    setProgress((current) => ({
      ...current,
      [assetId]: { checklistType, completedIds },
    }));
    setSavingAssets((current) => new Set(current).add(assetId));
    setError(null);
    try {
      const response = await fetch("/api/estate-features", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordType: "claim_progress",
          recordKey: assetId,
          payload: { checklistType, completedIds },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save checklist progress.");
    } catch (cause) {
      setProgress((current) => ({
        ...current,
        [assetId]: previous ?? { checklistType: "bank", completedIds: [] },
      }));
      setError(cause instanceof Error ? cause.message : "Could not save checklist progress.");
    } finally {
      setSavingAssets((current) => {
        const updated = new Set(current);
        updated.delete(assetId);
        return updated;
      });
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Claim Checklist Generator</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Track general documents and steps for insurance, bank, and EPF claims.
          Progress is saved against each vault asset.
        </p>
      </div>
      <Card className="flex items-start gap-3 border-amber-500/30 bg-amber-500/5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          Checklists are preparation aids, not official requirements. Requirements
          vary by institution, jurisdiction, and claim circumstances; confirm
          current forms and steps with the provider or official EPFO channels.
        </p>
      </Card>
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      {assets.length === 0 ? (
        <Card className="text-sm text-[var(--text-secondary)]">
          Add an asset to your vault to generate a claim checklist.
        </Card>
      ) : (
        <div className="space-y-4">
          {assets.map((asset) => {
            const current = progress[asset.id] ?? {
              checklistType: suggestedChecklist(asset),
              completedIds: [],
            };
            const checklist = CLAIM_CHECKLISTS[current.checklistType];
            const completed = new Set(current.completedIds);
            return (
              <Card key={asset.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{asset.name}</h2>
                    <p className="text-xs text-[var(--text-secondary)]">{asset.institution_name || "Institution not specified"}</p>
                  </div>
                  <Select
                    aria-label={`Checklist type for ${asset.name}`}
                    value={current.checklistType}
                    disabled={savingAssets.has(asset.id)}
                    onChange={(event) =>
                      void saveProgress(asset.id, event.target.value as ChecklistType, [])
                    }
                    className="max-w-52"
                  >
                    <option value="insurance">Insurance claim</option>
                    <option value="bank">Bank claim</option>
                    <option value="epf">EPF claim</option>
                  </Select>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  {completed.size} of {checklist.length} complete
                </div>
                <ul className="divide-y divide-[var(--border)]">
                  {checklist.map((item) => (
                    <li key={item.id}>
                      <label className="flex min-h-12 cursor-pointer items-start gap-3 py-3 text-sm">
                        <input
                          type="checkbox"
                          className="mt-1 accent-emerald-500"
                          checked={completed.has(item.id)}
                          disabled={savingAssets.has(asset.id)}
                          onChange={(event) => {
                            const next = new Set(completed);
                            if (event.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            void saveProgress(asset.id, current.checklistType, [...next]);
                          }}
                        />
                        <span>
                          <span className="mr-2 text-[10px] uppercase tracking-wide text-[var(--text-secondary)]">
                            {item.kind}
                          </span>
                          {item.label}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
