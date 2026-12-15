import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { CLAIM_CHECKLISTS } from "@/lib/services/feature-templates";
import { hasDisallowedCredentialWarning } from "@/lib/validation/schemas";
import {
  claimProgressRecordSchema,
  delegationRecordSchema,
  estateFeatureRecordTypeSchema,
  nomineeRecordSchema,
  subscriptionRecordSchema,
} from "@/lib/validation/feature-schemas";
import { recordAuditEvent } from "@/lib/services/audit";
import type { Profile } from "@/types/database";

const writeSchema = z.object({
  estateId: z.string().min(1).optional(),
  recordType: estateFeatureRecordTypeSchema,
  recordKey: z.string().trim().max(120).optional(),
  payload: z.unknown(),
});

async function getOwnerEstate(estateId: string | null, owner: Profile) {
  return estateId
    ? requireEstateOwner(estateId, owner)
    : getPrimaryEstateForOwner(owner.id);
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const recordType = estateFeatureRecordTypeSchema.safeParse(
    req.nextUrl.searchParams.get("recordType")
  );
  if (!recordType.success) return jsonError("Unsupported feature record type.", 400);

  try {
    const estate = await getOwnerEstate(
      req.nextUrl.searchParams.get("estateId"),
      auth.user
    );
    if (!estate) return jsonError("Forbidden.", 403);
    const records = await getDbRepo().listEstateFeatureRecords(
      estate.id,
      recordType.data
    );
    const responseRecords =
      recordType.data === "delegation"
        ? records.map((record) => {
            const expiresAt = record.payload.expiresAt;
            return {
              ...record,
              isActive:
                record.payload.status === "active" &&
                typeof expiresAt === "string" &&
                Date.parse(expiresAt) > Date.now(),
            };
          })
        : records;
    return jsonOk({ estate, records: responseRecords });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to load estate feature records.",
      mapServiceErrorToStatus(error)
    );
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const raw: unknown = await req.json().catch(() => null);
  const parsed = writeSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid feature record.", 400);
  }

  try {
    const estate = await getOwnerEstate(parsed.data.estateId ?? null, auth.user);
    if (!estate) return jsonError("Forbidden.", 403);
    const repo = getDbRepo();
    const { recordType, payload } = parsed.data;
    let recordKey = parsed.data.recordKey ?? "";
    let savedPayload: Record<string, unknown>;

    if (recordType === "nominee") {
      const value = nomineeRecordSchema.safeParse(payload);
      if (!value.success) {
        return jsonError(value.error.issues[0]?.message ?? "Invalid nominee.", 400);
      }
      if (!recordKey) return jsonError("Asset ID is required for a nominee record.", 400);
      const asset = await repo.getAssetById(recordKey);
      if (!asset || asset.estate_id !== estate.id) return jsonError("Asset not found.", 404);
      if (!value.data.nomineeName) {
        await repo.deleteEstateFeatureRecord(estate.id, recordType, recordKey);
        await recordAuditEvent({
          estateId: estate.id,
          actorId: auth.user.id,
          actorEmail: auth.user.email,
          actorRole: "owner",
          action: "estate_feature.nominee.clear",
          resourceType: "asset",
          resourceId: recordKey,
          status: "success",
        });
        return jsonOk({ record: null });
      }
      savedPayload = value.data;
    } else if (recordType === "subscription") {
      const value = subscriptionRecordSchema.safeParse(payload);
      if (!value.success) {
        return jsonError(value.error.issues[0]?.message ?? "Invalid subscription.", 400);
      }
      recordKey ||= crypto.randomUUID();
      savedPayload = value.data;
    } else if (recordType === "claim_progress") {
      const value = claimProgressRecordSchema.safeParse(payload);
      if (!value.success) {
        return jsonError(value.error.issues[0]?.message ?? "Invalid claim checklist.", 400);
      }
      if (!recordKey) return jsonError("Asset ID is required for checklist progress.", 400);
      const asset = await repo.getAssetById(recordKey);
      if (!asset || asset.estate_id !== estate.id) return jsonError("Asset not found.", 404);
      const knownIds = new Set(
        CLAIM_CHECKLISTS[value.data.checklistType].map((item) => item.id)
      );
      if (value.data.completedIds.some((id) => !knownIds.has(id))) {
        return jsonError("Checklist contains an unknown item.", 400);
      }
      savedPayload = value.data;
    } else if (recordType === "delegation") {
      const value = delegationRecordSchema.safeParse(payload);
      if (!value.success) {
        return jsonError(value.error.issues[0]?.message ?? "Invalid delegation.", 400);
      }
      if (value.data.delegateEmail === auth.user.email.trim().toLowerCase()) {
        return jsonError("You cannot delegate tasks to your own account.", 400);
      }
      const credentialWarning = hasDisallowedCredentialWarning(
        value.data.taskInstructions
      );
      if (credentialWarning) return jsonError(credentialWarning, 400);
      recordKey = crypto
        .createHash("sha256")
        .update(value.data.delegateEmail)
        .digest("hex");
      const activatedAt = new Date();
      savedPayload = {
        ...value.data,
        status: "active",
        activatedAt: activatedAt.toISOString(),
        expiresAt: new Date(
          activatedAt.getTime() + value.data.durationDays * 86_400_000
        ).toISOString(),
      };
    } else {
      if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        Object.keys(payload).length !== 0
      ) {
        return jsonError("Annual review does not accept a client payload.", 400);
      }
      recordKey = "annual";
      savedPayload = { lastReviewedAt: new Date().toISOString() };
    }

    const record = await repo.upsertEstateFeatureRecord({
      estate_id: estate.id,
      owner_id: auth.user.id,
      record_type: recordType,
      record_key: recordKey,
      payload: savedPayload,
    });
    await recordAuditEvent({
      estateId: estate.id,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "owner",
      action: `estate_feature.${recordType}.save`,
      resourceType: "estate_feature_record",
      resourceId: record.id,
      status: "success",
    });
    return jsonOk({ record });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to save estate feature record.",
      mapServiceErrorToStatus(error)
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const params = req.nextUrl.searchParams;
  const recordType = estateFeatureRecordTypeSchema.safeParse(params.get("recordType"));
  const recordKey = params.get("recordKey");
  if (!recordType.success || !recordKey) {
    return jsonError("Feature record type and key are required.", 400);
  }
  if (recordType.data === "annual_review") {
    return jsonError("Annual review history cannot be deleted here.", 400);
  }

  try {
    const estate = await getOwnerEstate(params.get("estateId"), auth.user);
    if (!estate) return jsonError("Forbidden.", 403);
    const repo = getDbRepo();
    const existing = await repo.getEstateFeatureRecord(
      estate.id,
      recordType.data,
      recordKey
    );
    if (!existing) return jsonError("Feature record not found.", 404);

    if (recordType.data === "delegation") {
      await repo.upsertEstateFeatureRecord({
        estate_id: estate.id,
        owner_id: auth.user.id,
        record_type: recordType.data,
        record_key: recordKey,
        payload: {
          ...existing.payload,
          status: "revoked",
          revokedAt: new Date().toISOString(),
        },
      });
    } else {
      await repo.deleteEstateFeatureRecord(estate.id, recordType.data, recordKey);
    }
    await recordAuditEvent({
      estateId: estate.id,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "owner",
      action: `estate_feature.${recordType.data}.${recordType.data === "delegation" ? "revoke" : "delete"}`,
      resourceType: "estate_feature_record",
      resourceId: existing.id,
      status: "success",
    });
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to delete estate feature record.",
      mapServiceErrorToStatus(error)
    );
  }
}
