import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { createVaultAsset } from "@/lib/services/vault";
import { createAssetSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const requestedEstateId = req.nextUrl.searchParams.get("estateId");
  const estate = requestedEstateId
    ? await requireEstateOwner(requestedEstateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate) {
    return jsonError("Forbidden: Estate access denied.", 403);
  }

  const repo = getDbRepo();
  const [assets, files, permissions] = await Promise.all([
    repo.listAssetsByEstate(estate.id),
    repo.listAssetFilesByEstate(estate.id),
    repo.listAssetPermissionsByEstate(estate.id),
  ]);

  return jsonOk({
    estate,
    assets: assets.map((a) => ({
      ...a,
      files: files.filter((f) => f.asset_id === a.id),
      permissions: permissions.filter((p) => p.asset_id === a.id),
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, createAssetSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const asset = await createVaultAsset(auth.user, {
      estateId: parsed.data.estateId,
      name: parsed.data.name,
      category: parsed.data.category,
      description: parsed.data.description,
      institutionName: parsed.data.institutionName,
      maskedReference: parsed.data.maskedReference,
      estimatedValue: parsed.data.estimatedValue ?? null,
      currency: parsed.data.currency,
      accessConditions: parsed.data.accessConditions,
      sensitivityLevel: parsed.data.sensitivityLevel,
      isEssential: parsed.data.isEssential,
    });
    return jsonOk({ asset }, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to create asset.",
      mapServiceErrorToStatus(err)
    );
  }
}
