import { DEFAULT_REQUEST_TTL_MS, detectUnresponsiveVerifiers, isAccessRequestExpired } from "@/lib/services/access-engine";
import { enforceIdentityLimit } from "@/lib/api/http";
import { requestFields, requestReview } from "@/lib/services/dto";
import { NextRequest } from "next/server";
import {
  jsonOk,
  toErrorResponse,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { submitEmergencyAccessRequest } from "@/lib/services/verification";
import { createAccessRequestSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const scope = req.nextUrl.searchParams.get("scope") || "all";
  const repo = getDbRepo();

  const [ownedEstates, benRecords, verRecords] = await Promise.all([
    repo.listEstatesByOwner(auth.user.id),
    auth.user.email_verified ? repo.listBeneficiariesByUser(auth.user.id) : [],
    auth.user.email_verified ? repo.listVerifiersByUser(auth.user.id) : [],
  ]);

  const ownerVerifiers = new Map<string, Awaited<ReturnType<typeof repo.listVerifiersByEstate>>>();
  const seenIds = new Set<string>();
  const collected = [];
  const activeGrants = new Map<string, { id: string; assetId: string; expiresAt: string }[]>();

  if (scope === "owner" || scope === "all") {
    for (const est of ownedEstates) {
      const estateRequests = await repo.listAccessRequestsByEstate(est.id);
      if (estateRequests.length) ownerVerifiers.set(est.id, await repo.listVerifiersByEstate(est.id));
      for (const r of estateRequests) {
        if (!seenIds.has(r.id)) {
          seenIds.add(r.id);
          collected.push({ ...r, perspective: "owner" as const });
        }
      }
      if (estateRequests.some((request) => request.status === "access_granted")) {
        const now = Date.now();
        for (const grant of await repo.listAccessGrantsByEstate(est.id)) {
          if (grant.status !== "active" || Date.parse(grant.expires_at) <= now) continue;
          const grants = activeGrants.get(grant.access_request_id) ?? [];
          grants.push({ id: grant.id, assetId: grant.asset_id, expiresAt: grant.expires_at });
          activeGrants.set(grant.access_request_id, grants);
        }
      }
    }
  }

  if (auth.user.email_verified && (scope === "beneficiary" || scope === "all")) {
    for (const r of await repo.listAccessRequestsByRequester(auth.user.id)) {
      if (!seenIds.has(r.id)) {
        seenIds.add(r.id);
        collected.push({ ...r, perspective: "beneficiary" as const });
      }
    }
  }

  if (scope === "verifier" || scope === "all") {
    for (const v of verRecords.filter((vr) => vr.status === "accepted" && !vr.revoked_at)) {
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
        ...requestFields(item),
        perspective: item.perspective,
        ...(item.perspective === "owner" ? {
          pastDeadline: isAccessRequestExpired(item, Date.now(),
            DEFAULT_REQUEST_TTL_MS + (item.status === "approved" ? item.waiting_period_hours_snapshot * 3600000 : 0)),
          pendingVerifiers: detectUnresponsiveVerifiers({
            request: item, votes, verifiers: ownerVerifiers.get(item.estate_id) ?? [],
          }).map(v => v.full_name),
        } : {}),
        estateName: estate?.name ?? "Estate",
        estateStatus: estate?.status ?? "active",
        beneficiaryName: ben?.full_name ?? "Beneficiary",
        requestedAssetCount: assetIds.length,
        requestedAssets: requestedAssets.map((a) => ({
          id: a!.id,
          name: a!.name,
          category: a!.category,
        })),
        ...(item.perspective === "owner" ? { activeGrants: activeGrants.get(item.id) ?? [] } : {}),
        ...requestReview(item.perspective, votes, evidence, ownerVerifiers.get(item.estate_id) ?? [], auth.user.id),
      };
    })
  );

  return jsonOk({
    requests: enriched,
    beneficiaryEstatesCount: benRecords.filter((b) => b.status === "accepted").length,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const throttled = await enforceIdentityLimit("submit", auth.user.id, 5, 3600000);
  if (throttled) return throttled;

  const parsed = await parseBodyWithSchema(req, createAccessRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const request = await submitEmergencyAccessRequest(auth.user, parsed.data);
    return jsonOk({ request: requestFields(request) }, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}
