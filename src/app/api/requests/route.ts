import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import {
  checkAndAlertUnresponsiveVerifiers,
  submitEmergencyAccessRequest,
} from "@/lib/services/verification";
import { createAccessRequestSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const scope = req.nextUrl.searchParams.get("scope") || "all";
  const repo = getDbRepo();

  const [ownedEstates, benRecords, verRecords] = await Promise.all([
    repo.listEstatesByOwner(auth.user.id),
    repo.listBeneficiariesByUser(auth.user.id, auth.user.email),
    repo.listVerifiersByUser(auth.user.id, auth.user.email),
  ]);

  const seenIds = new Set<string>();
  const collected = [];

  const unresponsiveAlerts: Array<{
    requestId: string;
    unresponsiveVerifiers: Array<{
      id: string;
      full_name: string;
      email: string;
      relationship: string;
    }>;
  }> = [];

  if (scope === "owner" || scope === "all") {
    for (const est of ownedEstates) {
      const alerts = await checkAndAlertUnresponsiveVerifiers(est.id);
      unresponsiveAlerts.push(...alerts);
      for (const r of await repo.listAccessRequestsByEstate(est.id)) {
        if (!seenIds.has(r.id)) {
          seenIds.add(r.id);
          collected.push({ ...r, perspective: "owner" as const });
        }
      }
    }
  }

  if (scope === "beneficiary" || scope === "all") {
    for (const r of await repo.listAccessRequestsByRequester(auth.user.id)) {
      if (!seenIds.has(r.id)) {
        seenIds.add(r.id);
        collected.push({ ...r, perspective: "beneficiary" as const });
      }
    }
  }

  if (scope === "verifier" || scope === "all") {
    for (const v of verRecords.filter((vr) => vr.status === "accepted")) {
      for (const r of await repo.listAccessRequestsByEstate(v.estate_id)) {
        if (!seenIds.has(r.id)) {
          seenIds.add(r.id);
          collected.push({ ...r, perspective: "verifier" as const });
        }
      }
    }
  }

  const enriched = await Promise.all(
    collected.map(async (item) => {
      const [estate, assetIds, votes, evidence, ben] = await Promise.all([
        repo.getEstateById(item.estate_id),
        repo.listRequestAssetIds(item.id),
        repo.listVerificationVotesByRequest(item.id),
        repo.listVerificationEvidenceByRequest(item.id),
        repo.getBeneficiaryById(item.beneficiary_id),
      ]);
      // Only expose asset names if caller is owner or the requesting beneficiary
      const canSeeAssetNames =
        estate?.owner_id === auth.user.id || item.requester_user_id === auth.user.id;
      const requestedAssets = canSeeAssetNames
        ? (
            await Promise.all(assetIds.map((aid) => repo.getAssetById(aid)))
          ).filter(Boolean)
        : [];
      return {
        ...item,
        estateName: estate?.name ?? "Estate",
        estateStatus: estate?.status ?? "active",
        beneficiaryName: ben?.full_name ?? "Beneficiary",
        requestedAssetCount: assetIds.length,
        requestedAssets: requestedAssets.map((a) => ({
          id: a!.id,
          name: a!.name,
          category: a!.category,
        })),
        votes,
        evidence,
      };
    })
  );

  return jsonOk({
    requests: enriched,
    unresponsiveAlerts,
    beneficiaryEstatesCount: benRecords.filter((b) => b.status === "accepted").length,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, createAccessRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const request = await submitEmergencyAccessRequest(auth.user, parsed.data);
    return jsonOk({ request }, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to submit emergency request.",
      mapServiceErrorToStatus(err)
    );
  }
}
