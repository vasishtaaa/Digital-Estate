import { parseUuidParam } from "@/lib/api/http";
import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  toErrorResponse,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import {
  authorizeAssetFileAccess,
  getAcceptedBeneficiaryForEstate,
  requireEstateOwner,
} from "@/lib/services/access-control";
import { deleteVaultAsset } from "@/lib/services/vault";
import {
  hasDisallowedCredentialWarning,
  updateAssetSchema,
} from "@/lib/validation/schemas";
import { recordAuditEvent } from "@/lib/services/audit";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { assetId } = await context.params;
  const invalidId = parseUuidParam(assetId);
  if (invalidId) return invalidId;
  const repo = getDbRepo();
  const asset = await repo.getAssetById(assetId);
  if (!asset) return jsonError("Asset not found.", 404);

  const isOwner = asset.owner_id === auth.user.id;
  if (!isOwner) {
    const ben = await getAcceptedBeneficiaryForEstate(asset.estate_id, auth.user);
    if (!ben) return jsonError("Unauthorized.", 403);
    const perms = await repo.listAssetPermissionsByBeneficiary(ben.id);
    const hasPerm = perms.some((p) => p.asset_id === asset.id && !p.revoked_at);
    if (!hasPerm) return jsonError("Unauthorized: Asset not assigned to you.", 403);
    const grant = await repo.getActiveAccessGrantForAsset(ben.id, asset.id);
    if (!grant) {
      return jsonOk({
        asset: {
          id: asset.id,
          name: asset.name,
          category: asset.category,
          access_conditions: asset.access_conditions,
          locked: true,
        },
        files: [],
        permissions: [],
      });
    }
  }

  const [files, permissions] = await Promise.all([
    repo.listAssetFilesByAsset(asset.id),
    isOwner ? repo.listAssetPermissionsByEstate(asset.estate_id) : Promise.resolve([]),
  ]);

  const authorizedFiles = isOwner
    ? files
    : (
        await Promise.all(
          files.map(async (f) => {
            const check = await authorizeAssetFileAccess({
              fileId: f.id,
              user: auth.user,
              mode: "preview",
            });
            const dl = await authorizeAssetFileAccess({
              fileId: f.id,
              user: auth.user,
              mode: "download",
            });
            return check.allowed || dl.allowed ? f : null;
          })
        )
      ).filter(Boolean);

  return jsonOk({
    asset,
    files: authorizedFiles,
    permissions: permissions.filter((p) => p.asset_id === asset.id),
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { assetId } = await context.params;
  const invalidId = parseUuidParam(assetId);
  if (invalidId) return invalidId;
  const repo = getDbRepo();
  const existing = await repo.getAssetById(assetId);
  if (!existing) return jsonError("Asset not found.", 404);

  try {
    await requireEstateOwner(existing.estate_id, auth.user);
  } catch (err) {
    return toErrorResponse(err);
  }

  const parsed = await parseBodyWithSchema(req, updateAssetSchema);
  if (!parsed.ok) return parsed.response;

  const warning = hasDisallowedCredentialWarning(
    Object.values(parsed.data).filter((value) => typeof value === "string").join(" ")
  );
  if (warning) return jsonError(warning, 400);

  const fields = {
    name: parsed.data.name,
    category: parsed.data.category,
    description: parsed.data.description,
    institution_name: parsed.data.institutionName,
    masked_reference: parsed.data.maskedReference,
    estimated_value: parsed.data.estimatedValue,
    currency: parsed.data.currency,
    access_conditions: parsed.data.accessConditions,
    sensitivity_level: parsed.data.sensitivityLevel,
    is_essential: parsed.data.isEssential,
  };
  const patch = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  const updated = await repo.updateAsset(assetId, patch);

  await recordAuditEvent({
    estateId: existing.estate_id,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: "owner",
    action: "asset.update",
    resourceType: "asset",
    resourceId: assetId,
    status: "success",
  });

  return jsonOk({ asset: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { assetId } = await context.params;
  const invalidId = parseUuidParam(assetId);
  if (invalidId) return invalidId;
  try {
    await deleteVaultAsset(auth.user, assetId);
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
