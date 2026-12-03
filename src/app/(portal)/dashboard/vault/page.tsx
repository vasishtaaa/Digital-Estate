"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FileLock2,
  Plus,
  Search,
  Upload,
  Lock,
  ArrowUpRight,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { ASSET_CATEGORY_LABELS, type Asset, type AssetFile } from "@/types/database";
import { formatBytes, formatCurrency, formatDateTime } from "@/lib/utils";

interface VaultAssetItem extends Asset {
  files: AssetFile[];
  permissions: Array<{ id: string; beneficiary_id: string; permission_level: string }>;
}

export default function DigitalVaultPage() {
  const [estate, setEstate] = useState<{
    id: string;
    name: string;
    storage_used_bytes: number;
    storage_quota_bytes: number;
  } | null>(null);
  const [assets, setAssets] = useState<VaultAssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "name" | "value">("newest");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/vault/assets")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setEstate(data.estate);
          setAssets(data.assets);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = assets.filter((a) => {
      if (category !== "all" && a.category !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.institution_name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "value")
        return (b.estimated_value ?? 0) - (a.estimated_value ?? 0);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [assets, search, category, sortBy]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const usedPct = estate
    ? Math.min(
        100,
        Math.round((estate.storage_used_bytes / estate.storage_quota_bytes) * 100)
      )
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Digital Vault</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            AES-256-GCM encrypted document and institutional asset registry.
          </p>
        </div>
        <Link href="/dashboard/vault/new">
          <Button>
            <Plus className="w-4 h-4" />
            Add New Asset
          </Button>
        </Link>
      </div>

      {/* Storage indicator & security guidance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 flex flex-col justify-center space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-500" />
              Private Encrypted Storage Usage
            </span>
            <span className="text-[var(--text-secondary)]">
              {formatBytes(estate?.storage_used_bytes ?? 0)} /{" "}
              {formatBytes(estate?.storage_quota_bytes ?? 104857600)} ({usedPct}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden border border-[var(--border)]">
            <div
              className="h-full bg-emerald-500"
              style={{ width: `${usedPct}%` }}
            />
          </div>
        </Card>

        <Card className="text-xs text-[var(--text-secondary)] leading-relaxed">
          <strong className="text-[var(--text-primary)] block mb-1">
            Credential Safety Policy
          </strong>
          Store institutional references, policy IDs, and recovery contacts—never raw
          banking passwords, PINs, OTPs, or cryptocurrency seed phrases.
        </Card>
      </div>

      {/* Search, filter, sort */}
      <Card className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-2.5" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by asset name, institution, or notes..."
            className="pl-9"
          />
        </div>
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All 11 Categories</option>
          {Object.entries(ASSET_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "name" | "value")}
        >
          <option value="newest">Sort: Recently Updated</option>
          <option value="name">Sort: Alphabetical</option>
          <option value="value">Sort: Estimated Value</option>
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileLock2 className="w-5 h-5" />}
          title={assets.length === 0 ? "Your encrypted vault is empty" : "No matching assets"}
          description="Add insurance policies, property deeds, financial records, or recovery instructions and attach AES-256-GCM encrypted files."
          action={
            <Link href="/dashboard/vault/new">
              <Button>
                <Upload className="w-4 h-4" />
                Create First Asset
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((asset) => (
            <Link key={asset.id} href={`/dashboard/vault/${asset.id}`}>
              <Card className="h-full hover:border-emerald-500/45 transition-colors flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone="zinc">{ASSET_CATEGORY_LABELS[asset.category]}</Badge>
                    <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  </div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)] line-clamp-1">
                    {asset.name}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {asset.description || "No description provided."}
                  </p>
                </div>

                <div className="space-y-2 border-t border-[var(--border)] pt-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Institution</span>
                    <span className="font-medium truncate max-w-[160px]">
                      {asset.institution_name || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Value</span>
                    <span className="font-medium">
                      {formatCurrency(asset.estimated_value, asset.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Attachments</span>
                    <span className="text-emerald-400 font-medium">
                      {asset.files.length} encrypted file{asset.files.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Beneficiaries</span>
                    <span>{asset.permissions.length} assigned</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] pt-1">
                    Updated {formatDateTime(asset.updated_at)}
                  </p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
