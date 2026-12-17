"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Plus, LockKeyhole, Paperclip, Search, ChevronRight, FileLock2, Landmark, ShieldCheck, ChartNoAxesCombined, House, CreditCard, Building2, KeyRound, Contact, Scale, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import s from "./vault.module.css";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CATEGORY_LABELS, type Asset, type AssetFile, type AssetPermission, type Beneficiary, type Estate } from "@/types/database";
import { cn, formatBytes } from "@/lib/utils";

type VaultAsset = Asset & { files: AssetFile[]; permissions: Pick<AssetPermission, "beneficiary_id" | "revoked_at">[] };
type VaultData = { estate: Estate | null; assets: VaultAsset[] };
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const icons = {
  bank_account: Landmark, insurance_policy: ShieldCheck, investment: ChartNoAxesCombined,
  property_document: House, loan_liability: CreditCard, business_document: Building2,
  digital_recovery: KeyRound, personal_document: Contact, legal_document: Scale, personal_message: Mail, other: FileLock2,
};
const sorting = {
  newest: (a: VaultAsset, b: VaultAsset) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
  name: (a: VaultAsset, b: VaultAsset) => a.name.localeCompare(b.name),
  sensitivity: (a: VaultAsset, b: VaultAsset) => ["critical", "high", "standard"].indexOf(a.sensitivity_level) - ["critical", "high", "standard"].indexOf(b.sensitivity_level),
  value: (a: VaultAsset, b: VaultAsset) => (b.estimated_value ?? 0) - (a.estimated_value ?? 0),
};

export default function DigitalVaultPage() {
  const [vault, setVault] = useState<VaultData | null>(null);
  const [people, setPeople] = useState<Record<string, string> | null>(null);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [group, setGroup] = useState("all");
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sortBy, setSortBy] = useState<keyof typeof sorting>("newest");
  const [layout, setLayout] = useState<"grid" | "list">("list");

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    fetch("/api/vault/assets", { signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: VaultData = await response.json();
      if (!signal.aborted) { setVault(data); setFailed(false); }
    }).catch(() => { if (!signal.aborted) setFailed(true); });
    fetch("/api/beneficiaries", { signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: { beneficiaries?: Beneficiary[] } = await response.json();
      if (!signal.aborted) {
        setPeople(Object.fromEntries((data.beneficiaries ?? []).filter(p => p.status === "accepted" || p.status === "invited").map(p => [p.id, p.full_name])));
        setPeopleFailed(false);
      }
    }).catch(() => { if (!signal.aborted) setPeopleFailed(true); });
    return () => controller.abort();
  }, [reload]);

  const entries = useMemo(() => (vault?.assets ?? []).map(asset => {
    const ids = new Set(asset.permissions.filter(p => !p.revoked_at).map(p => p.beneficiary_id));
    const recipients = people ? Array.from(ids).flatMap(id => people[id] ? [people[id]] : []) : null;
    return { asset, recipients };
  }), [vault, people]);

  const groups = [
    { id: "all", label: "All assets", count: entries.length },
    { id: "essential", label: "Essential", count: entries.filter(({ asset }) => asset.is_essential).length },
    { id: "unassigned", label: "Unassigned", count: people ? entries.filter(e => !e.recipients?.length).length : "—" },
  ];
  const filtered = useMemo(() => {
    const phrase = search.trim().toLocaleLowerCase();
    return entries.filter(({ asset, recipients }) =>
      (group === "all" || (group === "essential" ? asset.is_essential : recipients?.length === 0)) &&
      (category === "all" || asset.category === category) &&
      (!phrase || [asset.name, asset.institution_name, asset.description, ...(recipients ?? [])]
        .some(field => field.toLocaleLowerCase().includes(phrase)))
    ).sort((a,b) => sorting[sortBy](a.asset,b.asset));
  }, [entries, group, category, search, sortBy]);

  const estate = vault?.estate;
  const limited = !!search.trim() || category !== "all" || group !== "all";
  function clearFilters() {
    setSearch("");
    setCategory("all");
    setGroup("all");
  }

  return (
    <div className={s.vault}>
      <header className={s.heading}>
        <div>
          {estate && <p>{estate.name}</p>}
          <h1>Digital Vault</h1>
        </div>
        <Link href="/dashboard/vault/new" className={buttonVariants()}><Plus aria-hidden size={18} />Add New Asset</Link>
      </header>
      {failed && <Callout tone="danger" heading="Your vault couldn't load" role="alert"><Button type="button" variant="secondary" onClick={() => { setFailed(false); setReload(value => value + 1); }}>Try again</Button></Callout>}
      {!vault && !failed && <div role="status" aria-label="Loading vault" className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>}
      {vault && <>
        <div className={cn(s.summary, "de-priority")}>
          <div className={s.groups} role="group" aria-label="Filter assets">
            {groups.map(({id, label, count}) => (
              <button key={id} type="button" aria-pressed={group === id} disabled={id === "unassigned" && !people}
                onClick={() => setGroup(id)}>
                <span>{label}</span><strong className="tabular-nums">{count}</strong>
              </button>
            ))}
          </div>
          {estate && <div className={s.storage}>
            <div><LockKeyhole size={16} aria-hidden />Encrypted storage</div>
            <Progress aria-label="Encrypted storage used" value={estate.storage_used_bytes} max={estate.storage_quota_bytes || 1} />
            <p className="tabular-nums">{formatBytes(estate.storage_used_bytes)} of {formatBytes(estate.storage_quota_bytes)} used</p>
          </div>}
        </div>
        {peopleFailed && <Callout tone="warning" role="status" heading="Assignments unavailable">
          <Button variant="secondary" size="sm" onClick={() => setReload(n => n+1)}>Retry</Button>
        </Callout>}
        {!!entries.length && <>
          <div className={s.tools}>
            <div className={s.search}>
              <Search size={18} aria-hidden />
              <Input aria-label="Search assets" id="vault-search" type="search" value={search} onChange={e => setSearch(e.currentTarget.value)} placeholder="Search assets or people" />
            </div>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="vault-category" aria-label="Asset category"><SelectValue /></SelectTrigger>
              <SelectContent className="de-glass">
                <SelectItem value="all">All categories</SelectItem>
                {Object.entries(ASSET_CATEGORY_LABELS).map(([value,label]) => <SelectItem value={value} key={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={value => setSortBy(value as keyof typeof sorting)}>
              <SelectTrigger id="vault-sort" aria-label="Sort by"><SelectValue /></SelectTrigger>
              <SelectContent className="de-glass">
                <SelectItem value="newest">Recently updated</SelectItem>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="sensitivity">Sensitivity</SelectItem>
                <SelectItem value="value">Estimated value</SelectItem>
              </SelectContent>
            </Select>
            <div role="group" aria-label="Vault display" className={cn(s.switcher,"de-glass")}>
              <button aria-label="List" aria-pressed={layout === "list"} onClick={() => setLayout("list")}><List aria-hidden size={19} /></button>
              <button aria-label="Grid" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><LayoutGrid aria-hidden size={18} /></button>
            </div>
          </div>
          {limited && <div className={s.results}>
            <span role="status">{filtered.length} of {entries.length} assets</span>
            <button type="button" onClick={clearFilters}>Clear filters</button>
          </div>}
        </>}
        {filtered.length ? <section aria-label="Vault assets" className={layout === "list" ? s.list : s.grid}>
          {layout === "list" && <div className={s.columns} aria-hidden>
            <span>Asset</span><span>Assigned to</span><span>Sensitivity</span><span>Files</span><span>Updated</span>
          </div>}
          {filtered.map(({ asset, recipients }) => {
            const Icon = icons[asset.category];
            const level = asset.sensitivity_level;
            const fileCount = asset.files.length;
            return (
              <Link key={asset.id} href={`/dashboard/vault/${asset.id}`} className={s.entry}>
                <div className={s.identity}>
                  <span className={s.icon}><Icon size={21} aria-hidden /></span>
                  <div>
                    <h2>{asset.name}</h2>
                    <p>{ASSET_CATEGORY_LABELS[asset.category]}{asset.is_essential && <span className={s.essential}> · Essential</span>}</p>
                  </div>
                </div>
                <span className={s.person}>
                  <span className="sr-only">Assigned to </span>
                  {recipients === null ? peopleFailed ? "Unavailable" : "Loading…" : recipients.length ?
                    <>{recipients[0]}{recipients.length > 1 && ` +${recipients.length - 1}`}</> : "Unassigned"}
                </span>
                <span className={s.level}><span className="sr-only">Sensitivity </span><Badge tone={level === "critical" ? "rose" : level === "high" ? "amber" : "zinc"}>{level}</Badge></span>
                <span className={s.files}><Paperclip size={15} aria-hidden />{fileCount}<span className="sr-only"> {fileCount === 1 ? "file" : "files"}</span></span>
                <time dateTime={asset.updated_at}><span>Updated </span>{dateFormat.format(new Date(asset.updated_at))}</time>
                <ChevronRight className={s.arrow} size={17} aria-hidden />
              </Link>
            );
          })}
        </section> : entries.length
          ? <EmptyState title="No matching assets" description="Try another name or clear your filters to see all assets." />
          : <EmptyState title="Your encrypted vault is empty" description="Start with a document your family may need to find." action={<Link href="/dashboard/vault/new" className={buttonVariants()}>Create First Asset</Link>} />}
      </>}
    </div>
  );
}
