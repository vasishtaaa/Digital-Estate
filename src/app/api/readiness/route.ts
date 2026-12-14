import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { calculateEstateReadiness } from "@/lib/services/readiness";
import {
  buildPlanSimulationData,
  calculatePlanHealth,
} from "@/lib/services/plan-intelligence";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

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

  const planInput = {
    assets,
    beneficiaries,
    permissions,
    verifiers,
    checkinSettings,
  };
  const planHealth = calculatePlanHealth({
    estateId: estate.id,
    ...planInput,
  });
  const simulation = buildPlanSimulationData(planInput);

  return jsonOk({ estate, report, planHealth, simulation });
}
