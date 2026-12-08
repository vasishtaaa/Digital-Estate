import { getDbRepo } from "@/lib/db/repository";
import { evaluateAssetFileAuthorization } from "./access-engine";
import { recordAuditEvent } from "./audit";
import type {
  AccessGrant,
  Asset,
  Beneficiary,
  Estate,
  Profile,
  TrustedVerifier,
} from "@/types/database";

export async function getPrimaryEstateForOwner(ownerId: string): Promise<Estate> {
  const repo = getDbRepo();
  const estates = await repo.listEstatesByOwner(ownerId);
  if (estates.length > 0) return estates[0];
  return repo.createEstate({
    owner_id: ownerId,
    name: "Primary Digital Estate",
    description: "Encrypted family legacy and emergency access vault.",
  });
}

export async function requireEstateOwner(
  estateId: string,
  user: Profile
): Promise<Estate> {
  const estate = await getDbRepo().getEstateById(estateId);
  if (!estate || estate.owner_id !== user.id) {
    await recordAuditEvent({
      estateId: estate?.id ?? null,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.platform_role,
      action: "authz.owner_denied",
      resourceType: "estate",
      resourceId: estateId,
      status: "denied",
    });
    throw new Error("Forbidden: Estate owner permissions required.");
  }
  return estate;
}

export async function getAcceptedBeneficiaryForEstate(
  estateId: string,
  user: Profile
): Promise<Beneficiary | null> {
  const list = await getDbRepo().listBeneficiariesByEstate(estateId);
  return (
    list.find(
      (b) =>
        b.status === "accepted" &&
        (b.user_id === user.id || b.email.toLowerCase() === user.email.toLowerCase())
    ) ?? null
  );
}

export async function getAcceptedVerifierForEstate(
  estateId: string,
  user: Profile
): Promise<TrustedVerifier | null> {
  const list = await getDbRepo().listVerifiersByEstate(estateId);
  return (
    list.find(
      (v) =>
        v.status === "accepted" &&
        (v.user_id === user.id || v.email.toLowerCase() === user.email.toLowerCase())
    ) ?? null
  );
}

export async function authorizeAssetFileAccess(params: {
  fileId: string;
  user: Profile;
  mode: "preview" | "download";
}): Promise<{
  allowed: boolean;
  reason?: string;
  asset?: Asset;
  grant?: AccessGrant;
}> {
  const repo = getDbRepo();
  const file = await repo.getAssetFileById(params.fileId);
  if (!file) return { allowed: false, reason: "Document not found." };

  const asset = await repo.getAssetById(file.asset_id);
  if (!asset) return { allowed: false, reason: "Parent asset not found." };

  if (asset.owner_id === params.user.id) {
    const ownerCheck = evaluateAssetFileAuthorization({
      user: params.user,
      file,
      asset,
      beneficiary: null,
      permission: null,
      grant: null,
      mode: params.mode,
    });
    return ownerCheck.allowed
      ? { allowed: true, asset }
      : { allowed: false, reason: ownerCheck.reason, asset };
  }

  // Administrators and verifiers NEVER bypass asset encryption to view owner vault files
  const ben = await getAcceptedBeneficiaryForEstate(file.estate_id, params.user);
  const perms = ben ? await repo.listAssetPermissionsByBeneficiary(ben.id) : [];
  const perm = perms.find((p) => p.asset_id === asset.id && !p.revoked_at) ?? null;
  const grant = ben ? await repo.getActiveAccessGrantForAsset(ben.id, asset.id) : null;

  const authz = evaluateAssetFileAuthorization({
    user: params.user,
    file,
    asset,
    beneficiary: ben,
    permission: perm,
    grant,
    mode: params.mode,
  });

  if (!authz.allowed) {
    return { allowed: false, reason: authz.reason };
  }

  return { allowed: true, asset, grant: grant ?? undefined };
}
