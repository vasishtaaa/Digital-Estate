import { evaluateAssetFileAuthorization } from "./access-engine";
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

export async function getPrimaryEstateForOwner(ownerId: string): Promise<Estate | null> {
  return getDbRepo().getPrimaryEstateByOwner(ownerId);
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

  const owner = asset.owner_id === params.user.id;
  if (!owner) requireVerifiedEmail(params.user);
  const beneficiary = owner ? null : await getAcceptedBeneficiaryForEstate(file.estate_id, params.user);
  const [permissions, grant] = beneficiary ? await Promise.all([
    repo.listAssetPermissionsByBeneficiary(beneficiary.id),
    repo.getActiveAccessGrantForAsset(beneficiary.id, asset.id),
  ]) : [[], null] as const;
  const permission = permissions.find((p) => p.asset_id === asset.id && !p.revoked_at) ?? null;
  const decision = evaluateAssetFileAuthorization({
    user: params.user, mode: params.mode, file, asset, beneficiary, permission, grant,
  });
  if (!decision.allowed) return decision;
  return { allowed: true, asset, grant: grant ?? undefined };
}
