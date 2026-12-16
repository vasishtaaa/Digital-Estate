import { jsonError, jsonOk, parseBodyWithSchema, parseUuidParam, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { getDbRepo } from "@/lib/db/repository";
import { assignAssetPermission } from "@/lib/services/people";
import { assignPermissionSchema } from "@/lib/validation/schemas";
import { recordAuditEvent } from "@/lib/services/audit";

export const POST = withRateLimit("default.write", async (auth, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, assignPermissionSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const permission = await assignAssetPermission(auth.user, parsed.data);
    return jsonOk({ permission }, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const DELETE = withRateLimit("default.write", async (auth, req: NextRequest) => {
  const permissionId = req.nextUrl.searchParams.get("permissionId");
  if (!permissionId) return jsonError("permissionId is required.", 400);
  const invalidId = parseUuidParam(permissionId);
  if (invalidId) return invalidId;

  try {
    const repo = getDbRepo();
    const permission = await repo.getAssetPermissionById(permissionId);
    const estate = permission && await repo.getEstateById(permission.estate_id);
    if (!estate || estate.owner_id !== auth.user.id || !await repo.revokeAssetPermission(permissionId, estate.id)) {
      return jsonError("Permission not found.", 404);
    }
    const estateId = estate.id;
    await recordAuditEvent({
      estateId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "owner",
      action: "asset_permission.revoke",
      resourceType: "asset_permission",
      resourceId: permissionId,
      status: "success",
    });
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
});
