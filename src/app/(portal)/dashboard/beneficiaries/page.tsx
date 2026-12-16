"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Trash2, UserPlus, Users } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import type { Asset, AssetPermission, Beneficiary, PermissionLevel } from "@/types/database";
import { useAccessibility } from "@/components/providers/accessibility-provider";

export default function BeneficiariesPage() {
  const { toast } = useToast();
  const { t } = useAccessibility();
  const [estateId, setEstateId] = useState("");
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [permissions, setPermissions] = useState<AssetPermission[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState("Spouse");
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);

  const [permAssetId, setPermAssetId] = useState("");
  const [permBenId, setPermBenId] = useState("");
  const [permLevel, setPermLevel] = useState<PermissionLevel>("view_and_download");

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetch("/api/beneficiaries"), fetch("/api/vault/assets")])
      .then(async ([bRes, aRes]) => {
        if (cancelled) return;
        if (bRes.ok && aRes.ok) {
          const bData = await bRes.json();
          const aData = await aRes.json();
          setEstateId(bData.estate.id);
          setBeneficiaries(bData.beneficiaries);
          setPermissions(bData.permissions);
          setAssets(aData.assets);
          if (aData.assets[0]?.id) setPermAssetId((p) => p || aData.assets[0].id);
          const firstActiveBen = bData.beneficiaries.find(
            (b: Beneficiary) => b.status !== "revoked"
          );
          if (firstActiveBen) setPermBenId((p) => p || firstActiveBen.id);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/beneficiaries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estateId, fullName, email, relationship }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: t("invitationFailed"), description: data.error });
      return;
    }
    setLatestInviteUrl(data.invitationUrl);
    setFullName("");
    setEmail("");
    toast({
      kind: "success",
      title: t("beneficiaryInvitationCreated"),
      description: t("beneficiaryInvitationDescription"),
    });
    await load();
  };

  const handleAssignPermission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permAssetId || !permBenId) return;
    const res = await fetch("/api/permissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estateId,
        assetId: permAssetId,
        beneficiaryId: permBenId,
        permissionLevel: permLevel,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: t("assignmentFailed"), description: data.error });
      return;
    }
    toast({ kind: "success", title: t("assetPermissionSaved") });
    await load();
  };

  const handleRevokeBeneficiary = async (id: string) => {
    const res = await fetch(`/api/beneficiaries?beneficiaryId=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast({ kind: "success", title: t("beneficiaryRevoked") });
      await load();
    }
  };

  const handleRevokePermission = async (permissionId: string) => {
    const res = await fetch(
      `/api/permissions?permissionId=${permissionId}&estateId=${estateId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast({ kind: "success", title: t("assetPermissionRevoked") });
      await load();
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const benMap = new Map(beneficiaries.map((b) => [b.id, b]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("beneficiariesAssetPermissions")}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {t("beneficiariesDescription")}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <form onSubmit={handleInvite} className="space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-500" />
              {t("inviteBeneficiary")}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="bName">{t("fullName")}</FieldLabel>
                <Input
                  id="bName"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t("beneficiaryNamePlaceholder")}
                />
              </div>
              <div>
                <FieldLabel htmlFor="bRel">{t("relationship")}</FieldLabel>
                <Input
                  id="bRel"
                  required
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder={t("relationshipPlaceholder")}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="bEmail">{t("emailAddress")}</FieldLabel>
              <Input
                id="bEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
              />
            </div>
            <Button type="submit" className="w-full">
              {t("sendBeneficiaryInvitation")}
            </Button>
          </form>

          {latestInviteUrl && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1.5">
              <p className="font-medium text-emerald-400">
                {t("invitationLinkGenerated")}
              </p>
              <div className="flex items-center gap-2">
                <code className="truncate flex-1">{latestInviteUrl}</code>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `${window.location.origin}${latestInviteUrl}`
                    );
                    toast({ kind: "info", title: t("invitationLinkCopied") });
                  }}
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sr-only">{t("copyInviteLink")}</span>
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card>
          <form onSubmit={handleAssignPermission} className="space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-500" />
              {t("assignAssetPermission")}
            </h2>
            <div>
              <FieldLabel htmlFor="pAsset">Vault Asset</FieldLabel>
              <Select
                id="pAsset"
                value={permAssetId}
                onChange={(e) => setPermAssetId(e.target.value)}
              >
                {assets.length === 0 && <option value="">{t("addAssetFirst")}</option>}
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="pBen">Beneficiary</FieldLabel>
                <Select
                  id="pBen"
                  value={permBenId}
                  onChange={(e) => setPermBenId(e.target.value)}
                >
                  {beneficiaries.filter((b) => b.status !== "revoked").length === 0 && (
                    <option value="">{t("inviteBeneficiaryFirst")}</option>
                  )}
                  {beneficiaries
                    .filter((b) => b.status !== "revoked")
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.full_name} ({b.status})
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="pLvl">{t("permissionLevel")}</FieldLabel>
                <Select
                  id="pLvl"
                  value={permLevel}
                  onChange={(e) => setPermLevel(e.target.value as PermissionLevel)}
                >
                  <option value="view">{t("viewOnly")}</option>
                  <option value="download">{t("downloadOnly")}</option>
                  <option value="view_and_download">{t("viewDownload")}</option>
                </Select>
              </div>
            </div>
            <Button
              type="submit"
              variant="secondary"
              className="w-full"
              disabled={!permAssetId || !permBenId}
            >
              {t("saveGranularPermission")}
            </Button>
          </form>
        </Card>
      </div>

      {/* Beneficiaries list */}
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">{t("nominatedBeneficiaries")}</h2>
        {beneficiaries.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title={t("noBeneficiariesNominated")}
            description={t("noBeneficiariesDescription")}
          />
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {beneficiaries.map((b) => (
              <div
                key={b.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{b.full_name}</p>
                    <Badge
                      tone={
                        b.status === "accepted"
                          ? "emerald"
                          : b.status === "invited"
                            ? "amber"
                            : "rose"
                      }
                    >
                      {b.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {b.email} • {b.relationship}
                  </p>
                </div>
                {b.status !== "revoked" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRevokeBeneficiary(b.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    {t("revoke")}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Active Permissions Matrix */}
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">{t("assetAssignmentMatrix")}</h2>
        {permissions.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            {t("noAssetPermissions")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
                  <th className="py-2 pr-4">{t("asset")}</th>
                  <th className="py-2 pr-4">{t("beneficiary")}</th>
                  <th className="py-2 pr-4">{t("permission")}</th>
                  <th className="py-2 text-right">{t("action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {permissions.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-medium">
                      {assetMap.get(p.asset_id)?.name ?? p.asset_id}
                    </td>
                    <td className="py-2.5 pr-4">
                      {benMap.get(p.beneficiary_id)?.full_name ?? p.beneficiary_id}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge tone="emerald">
                        {p.permission_level.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRevokePermission(p.id)}
                        className="text-rose-400 hover:underline"
                      >
                        {t("revoke")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
