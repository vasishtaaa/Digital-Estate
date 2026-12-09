import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  toErrorResponse,
  parseBodyWithSchema,
  parseUuidParam,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { requireEstateOwner } from "@/lib/services/access-control";
import { assignAssetPermission } from "@/lib/services/people";
import { assignPermissionSchema } from "@/lib/validation/schemas";
import { recordAuditEvent } from "@/lib/services/audit";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, assignPermissionSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const permission = await assignAssetPermission(auth.user, parsed.data);
    return jsonOk({ permission }, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const permissionId = req.nextUrl.searchParams.get("permissionId");
  const estateId = req.nextUrl.searchParams.get("estateId");
  if (!permissionId || !estateId) {
    return jsonError("permissionId and estateId are required.", 400);
  }

  const invalidId = parseUuidParam(permissionId) ?? parseUuidParam(estateId);
  if (invalidId) return invalidId;

  try {
    await requireEstateOwner(estateId, auth.user);
    if (!await getDbRepo().revokeAssetPermission(permissionId, estateId)) return jsonError("Permission not found.", 404);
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
}
