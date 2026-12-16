import { calculatePlanHealth, buildPlanSimulationData } from "@/lib/services/plan-intelligence";
import { jsonError, jsonOk, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { calculateEstateReadiness } from "@/lib/services/readiness";

export const GET = withRateLimit("default.read", async (auth, req: NextRequest) => {
  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate && !estateId) return jsonOk({ estate: null, report: null });
  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [assets, beneficiaries, permissions, verifiers, checkinSettings, emergencyCard] =
    await Promise.all([
      repo.listAssetsByEstate(estate.id),
      repo.listBeneficiariesByEstate(estate.id),
      repo.listAssetPermissionsByEstate(estate.id),
      repo.listVerifiersByEstate(estate.id),
      repo.getCheckinSettingsByEstate(estate.id),
      repo.getEmergencyCardByEstate(estate.id),
    ]);

  const report = calculateEstateReadiness({
    owner: auth.user,
    assets,
    beneficiaries,
    permissions,
    verifiers,
    checkinSettings,
    emergencyCard,
  });

  const input = { assets, beneficiaries, permissions, verifiers, checkinSettings };
  return jsonOk({ estate, report, planHealth: calculatePlanHealth({ estateId: estate.id, ...input }), simulation: buildPlanSimulationData(input) });
});
