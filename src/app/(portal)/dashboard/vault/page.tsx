"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Plus } from "lucide-react";
import { AssetCard } from "@/components/estate/asset-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldLabel } from "@/components/ui/field-label";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CATEGORY_LABELS, type Asset, type AssetFile, type AssetPermission, type Beneficiary, type Estate } from "@/types/database";
import { cn, formatBytes } from "@/lib/utils";

type VaultAsset = Asset & { files: AssetFile[]; permissions: Pick<AssetPermission, "beneficiary_id">[] };
type VaultData = { estate: Estate | null; assets: VaultAsset[] };
const sorting = {
  newest: (a: VaultAsset, b: VaultAsset) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
  name: (a: VaultAsset, b: VaultAsset) => a.name.localeCompare(b.name),
  sensitivity: (a: VaultAsset, b: VaultAsset) => ["critical", "high", "standard"].indexOf(a.sensitivity_level) - ["critical", "high", "standard"].indexOf(b.sensitivity_level),
  value: (a: VaultAsset, b: VaultAsset) => (b.estimated_value ?? 0) - (a.estimated_value ?? 0),
};

export default function DigitalVaultPage() {
  const [vault, setVault] = useState<VaultData | null>(null);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [now, setNow] = useState(0);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sortBy, setSortBy] = useState<keyof typeof sorting>("newest");
  const [layout, setLayout] = useState<"grid" | "list">("grid");

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    fetch("/api/vault/assets", { signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: VaultData = await response.json();
      if (!signal.aborted) { setVault(data); setNow(Date.now()); setFailed(false); }
    }).catch(() => { if (!signal.aborted) setFailed(true); });
    fetch("/api/beneficiaries", { signal }).then(async (response) => {
      if (!response.ok) return;
      const data: { beneficiaries?: Beneficiary[] } = await response.json();
      if (!signal.aborted) setPeople(Object.fromEntries((data.beneficiaries ?? []).map((person) => [person.id, person.full_name])));
    }).catch(() => {});
    return () => controller.abort();
  }, [reload]);

  const filtered = useMemo(() => {
    const phrase = search.trim().toLocaleLowerCase();
    return (vault?.assets ?? []).filter((asset) =>
      (category === "all" || asset.category === category) &&
      (!phrase || [asset.name, asset.institution_name, asset.description].some((field) => field.toLocaleLowerCase().includes(phrase)))
    ).sort(sorting[sortBy]);
  }, [vault, category, search, sortBy]);

  return (
    <div className="space-y-5">
      <PageHeader heading="Digital Vault" description="Your private archive of documents and instructions."
        action={<Link href="/dashboard/vault/new" className={buttonVariants()}><Plus aria-hidden className="size-4" />Add New Asset</Link>} />
      {failed && <Callout tone="danger" heading="Your vault couldn't load" role="alert"><Button type="button" variant="secondary" onClick={() => { setFailed(false); setReload((value) => value + 1); }}>Try again</Button></Callout>}
      {!vault && !failed && <div role="status" aria-label="Loading vault" className="space-y-4"><Skeleton className="h-20" /><Skeleton className="h-56" /></div>}
      {vault && <>
        {vault.estate && <div className="space-y-2">
          <p className="text-sm tabular-nums text-ink-muted">Encrypted storage · {formatBytes(vault.estate.storage_used_bytes)} of {formatBytes(vault.estate.storage_quota_bytes)}</p>
          <Progress aria-label="Encrypted storage used" value={vault.estate.storage_used_bytes} max={vault.estate.storage_quota_bytes || 1} />
        </div>}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] xl:items-end">
          <div>
            <FieldLabel htmlFor="vault-search">Search assets</FieldLabel>
            <Input id="vault-search" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Name, institution, or notes" />
          </div>
          <div>
            <FieldLabel htmlFor="vault-category">Asset category</FieldLabel>
            <NativeSelect id="vault-category" value={category} onChange={(event) => setCategory(event.currentTarget.value)}>
              <option value="all">All categories</option>
              {Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </NativeSelect>
          </div>
          <div>
            <FieldLabel htmlFor="vault-sort">Sort by</FieldLabel>
            <NativeSelect id="vault-sort" value={sortBy} onChange={(event) => setSortBy(event.currentTarget.value as keyof typeof sorting)}>
              <option value="newest">Recently updated</option><option value="name">Name</option><option value="sensitivity">Sensitivity</option><option value="value">Estimated value</option>
            </NativeSelect>
          </div>
          <div role="group" aria-label="Vault display" className="flex flex-wrap gap-1">
            <Button type="button" variant={layout === "grid" ? "outline" : "ghost"} aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><LayoutGrid aria-hidden className="size-4" />Grid</Button>
            <Button type="button" variant={layout === "list" ? "outline" : "ghost"} aria-pressed={layout === "list"} onClick={() => setLayout("list")}><List aria-hidden className="size-4" />List</Button>
          </div>
        </div>

        {filtered.length > 0 ? (
          <div className={cn("grid gap-3", layout === "grid" && "md:grid-cols-2 xl:grid-cols-3")}>
            {filtered.map((asset) => <AssetCard key={asset.id}
              name={asset.name} category={asset.category} institution={asset.institution_name} sensitivity={asset.sensitivity_level}
              fileCount={asset.files.length}
              beneficiaries={asset.permissions.flatMap(({ beneficiary_id: id }) => people[id] ? [{ id, name: people[id] }] : [])}
              updated={asset.updated_at} now={now} href={`/dashboard/vault/${asset.id}`} compact={layout === "list"}
            />)}
          </div>
        ) : vault.assets.length
          ? <EmptyState title="No matching assets" description="Try a different search or category." action={<Button type="button" variant="secondary" onClick={() => { setSearch(""); setCategory("all"); }}>Clear filters</Button>} />
          : <EmptyState title="Your encrypted vault is empty" description="Start with a document your family may need to find." action={<Link href="/dashboard/vault/new" className={buttonVariants()}>Create First Asset</Link>} />}
      </>}
    </div>
  );
}
