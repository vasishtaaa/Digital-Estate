import { NextRequest } from "next/server";
import {
  DEFAULT_VERIFIER_UNRESPONSIVE_HOURS,
  detectUnresponsiveVerifiers,
} from "@/lib/services/access-engine";
import { jsonError, jsonOk, mapServiceErrorToStatus, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { getUnresponsiveVerifierInvites } from "@/lib/services/feature-templates";
import { recordAuditEvent } from "@/lib/services/audit";

const REVIEW_INTERVAL_MS = 365 * 86_400_000;
const UNANSWERED_INVITE_DAYS = 14;

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  try {
    const requestedEstateId = req.nextUrl.searchParams.get("estateId");
    const estate = requestedEstateId
      ? await requireEstateOwner(requestedEstateId, auth.user)
      : await getPrimaryEstateForOwner(auth.user.id);
    if (!estate) return jsonError("Forbidden.", 403);

    const repo = getDbRepo();
    const [assets, verifiers, requests, reviewRecord] = await Promise.all([
      repo.listAssetsByEstate(estate.id),
      repo.listVerifiersByEstate(estate.id),
      repo.listAccessRequestsByEstate(estate.id),
      repo.getEstateFeatureRecord(estate.id, "annual_review", "annual"),
    ]);
    const now = Date.now();
    const staleAssets = assets.filter((asset) => {
      const updatedAt = Date.parse(asset.updated_at);
      return Number.isFinite(updatedAt) && now - updatedAt > REVIEW_INTERVAL_MS;
    });
    const unansweredInvites = getUnresponsiveVerifierInvites(
      verifiers,
      now,
      UNANSWERED_INVITE_DAYS
    ).map((verifier) => ({
      id: verifier.id,
      name: verifier.full_name,
      invitedAt: verifier.invited_at,
      daysWaiting: Math.floor((now - Date.parse(verifier.invited_at)) / 86_400_000),
    }));

    const votesByRequest = await Promise.all(
      requests.map((request) => repo.listVerificationVotesByRequest(request.id))
    );
    const unresponsiveVotes = requests.flatMap((request, index) => {
      const unresponsive = detectUnresponsiveVerifiers({
        request,
        verifiers,
        votes: votesByRequest[index],
        unresponsiveHours: DEFAULT_VERIFIER_UNRESPONSIVE_HOURS,
        nowMs: now,
      });
      return unresponsive.length
        ? [{
            requestId: request.id,
            submittedAt: request.submitted_at,
            status: request.status,
            verifiers: unresponsive.map(({ id, full_name }) => ({
              id,
              name: full_name,
            })),
          }]
        : [];
    });

    const reviewedAt =
      typeof reviewRecord?.payload.lastReviewedAt === "string"
        ? reviewRecord.payload.lastReviewedAt
        : estate.created_at;
    const reviewedAtMs = Date.parse(reviewedAt);
    const nextReviewDueAt = Number.isFinite(reviewedAtMs)
      ? new Date(reviewedAtMs + REVIEW_INTERVAL_MS).toISOString()
      : new Date(0).toISOString();

    return jsonOk({
      estate,
      reviewedAt,
      nextReviewDueAt,
      due: !Number.isFinite(reviewedAtMs) || now >= reviewedAtMs + REVIEW_INTERVAL_MS,
      staleAssets: staleAssets.map(({ id, name, updated_at }) => ({ id, name, updated_at })),
      unansweredInvites,
      unresponsiveVotes,
      invitationResponseWindowDays: UNANSWERED_INVITE_DAYS,
      verifierResponseWindowHours: DEFAULT_VERIFIER_UNRESPONSIVE_HOURS,
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Could not generate annual plan report.",
      mapServiceErrorToStatus(error)
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const body: unknown = await req.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !("estateId" in body) ||
    typeof body.estateId !== "string"
  ) {
    return jsonError("Estate ID is required.", 400);
  }

  try {
    const estate = await requireEstateOwner(body.estateId, auth.user);
    const now = new Date().toISOString();
    const record = await getDbRepo().upsertEstateFeatureRecord({
      estate_id: estate.id,
      owner_id: auth.user.id,
      record_type: "annual_review",
      record_key: "annual",
      payload: { lastReviewedAt: now },
    });
    await recordAuditEvent({
      estateId: estate.id,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "owner",
      action: "annual_plan_review.completed",
      resourceType: "estate_feature_record",
      resourceId: record.id,
      status: "success",
    });
    return jsonOk({ reviewedAt: now });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Could not record annual plan review.",
      mapServiceErrorToStatus(error)
    );
  }
}
