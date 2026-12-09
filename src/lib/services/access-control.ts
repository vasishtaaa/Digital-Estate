import { Forbidden } from "@/lib/errors";
import { getDbRepo } from "@/lib/db/repository";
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
    throw new Forbidden("Forbidden: Estate owner permissions required.");
  }
  return estate;
}

export class ForbiddenError extends Forbidden {}

export function requireVerifiedEmail(user: Profile) {
  if (!user.email_verified) throw new ForbiddenError("Forbidden: Verify your email address first.");
}

export async function getAcceptedBeneficiaryForEstate(
  estateId: string,
  user: Profile
): Promise<Beneficiary | null> {
  if (!user.email_verified) return null;
  const list = await getDbRepo().listBeneficiariesByEstate(estateId);
  return (
    list.find(
      (b) =>
        b.status === "accepted" &&
        b.user_id === user.id
    ) ?? null
  );
}

export async function getAcceptedVerifierForEstate(
  estateId: string,
  user: Profile
): Promise<TrustedVerifier | null> {
  if (!user.email_verified) return null;
  const list = await getDbRepo().listVerifiersByEstate(estateId);
  return (
    list.find(
      (v) =>
        v.status === "accepted" &&
        v.user_id === user.id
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

  // Estate owner always has authorized access to their own encrypted files
  if (asset.owner_id === params.user.id) {
    return { allowed: true, asset };
  }

  requireVerifiedEmail(params.user);
  // Administrators and verifiers NEVER bypass asset encryption to view owner vault files
  const ben = await getAcceptedBeneficiaryForEstate(file.estate_id, params.user);
  if (!ben) {
    return {
      allowed: false,
      reason: "Unauthorized: You are not an accepted beneficiary for this estate.",
    };
  }

  // Must have non-revoked asset permission AND an active, unexpired access_grant
  const perms = await repo.listAssetPermissionsByBeneficiary(ben.id);
  const perm = perms.find((p) => p.asset_id === asset.id && !p.revoked_at);
  if (!perm) {
    return {
      allowed: false,
      reason: "Unauthorized: This asset was never assigned to you.",
    };
  }

  const grant = await repo.getActiveAccessGrantForAsset(ben.id, asset.id);
  if (!grant) {
    return {
      allowed: false,
      reason:
        "Locked: Emergency verification and waiting period release have not been granted for this asset.",
    };
  }

  if (params.mode === "download" && grant.permission_level === "view") {
    return {
      allowed: false,
      reason: "Your permission level is View-Only; downloading is disabled for this asset.",
    };
  }
  if (params.mode === "preview" && grant.permission_level === "download") {
    return {
      allowed: false,
      reason: "Your permission level is Download-Only; inline preview is disabled.",
    };
  }

  return { allowed: true, asset, grant };
}
