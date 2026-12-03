import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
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
    return jsonError(
      err instanceof Error ? err.message : "Failed to assign permission.",
      mapServiceErrorToStatus(err)
    );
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

  try {
    await requireEstateOwner(estateId, auth.user);
    await getDbRepo().revokeAssetPermission(permissionId);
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
    return jsonError(
      err instanceof Error ? err.message : "Failed to revoke permission.",
      mapServiceErrorToStatus(err)
    );
  }
}
