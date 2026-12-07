import { enforceIdentityLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { inviteBeneficiary, revokeBeneficiaryRole } from "@/lib/services/people";
import { invitePersonSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [beneficiaries, permissions, invitations] = await Promise.all([
    repo.listBeneficiariesByEstate(estate.id),
    repo.listAssetPermissionsByEstate(estate.id),
    repo.listInvitationsByEstate(estate.id),
  ]);

  return jsonOk({
    estate,
    beneficiaries,
    permissions,
    invitations: invitations.filter((i) => i.role_type === "beneficiary"),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const throttled = await enforceIdentityLimit("invite", auth.user.id, 20, 3600000);
  if (throttled) return throttled;

  const parsed = await parseBodyWithSchema(req, invitePersonSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const res = await inviteBeneficiary(auth.user, parsed.data);
    return jsonOk(res, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to invite beneficiary.",
      mapServiceErrorToStatus(err)
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const beneficiaryId = req.nextUrl.searchParams.get("beneficiaryId");
  if (!beneficiaryId) return jsonError("beneficiaryId is required.", 400);

  try {
    await revokeBeneficiaryRole(auth.user, beneficiaryId);
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to revoke beneficiary.",
      mapServiceErrorToStatus(err)
    );
  }
}
