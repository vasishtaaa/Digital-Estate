import { NextRequest } from "next/server";
import { jsonError, jsonOk, mapServiceErrorToStatus, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { findNomineeMismatches } from "@/lib/services/feature-templates";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  try {
    const estateId = req.nextUrl.searchParams.get("estateId");
    const estate = estateId
      ? await requireEstateOwner(estateId, auth.user)
      : await getPrimaryEstateForOwner(auth.user.id);
    if (!estate) return jsonError("Forbidden.", 403);

    const repo = getDbRepo();
    const [assets, beneficiaries, nomineeRecords] = await Promise.all([
      repo.listAssetsByEstate(estate.id),
      repo.listBeneficiariesByEstate(estate.id),
      repo.listEstateFeatureRecords(estate.id, "nominee"),
    ]);
    const nomineeByAssetId = new Map<string, string>();
    for (const record of nomineeRecords) {
      const nomineeName = record.payload.nomineeName;
      if (typeof nomineeName !== "string") {
        throw new Error("A saved nominee record has invalid data.");
      }
      nomineeByAssetId.set(record.record_key, nomineeName);
    }

    const mismatches = findNomineeMismatches({
      assets,
      nomineeByAssetId,
      beneficiaries,
    });
    const mismatchAssetIds = new Set(mismatches.map((item) => item.assetId));
    return jsonOk({
      estate,
      assets: assets.map((asset) => ({
        id: asset.id,
        name: asset.name,
        nominee: nomineeByAssetId.get(asset.id) ?? "",
        matchesPlan:
          !nomineeByAssetId.has(asset.id) || !mismatchAssetIds.has(asset.id),
      })),
      mismatches,
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Could not check nominees.",
      mapServiceErrorToStatus(error)
    );
  }
}
