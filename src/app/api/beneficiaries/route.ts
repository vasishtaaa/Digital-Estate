import { jsonError, jsonOk, parseBodyWithSchema, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { inviteBeneficiary, revokeBeneficiaryRole } from "@/lib/services/people";
import { invitePersonSchema } from "@/lib/validation/schemas";

export const GET = withRateLimit("default.read", async (auth, req: NextRequest) => {
  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate && !estateId) return jsonOk({ estate: null, beneficiaries: [], permissions: [], invitations: [] });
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
});

export const POST = withRateLimit("invite", async (auth, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, invitePersonSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const res = await inviteBeneficiary(auth.user, parsed.data);
    return jsonOk(res, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const DELETE = withRateLimit("default.write", async (auth, req: NextRequest) => {
  const beneficiaryId = req.nextUrl.searchParams.get("beneficiaryId");
  if (!beneficiaryId) return jsonError("beneficiaryId is required.", 400);

  try {
    await revokeBeneficiaryRole(auth.user, beneficiaryId);
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
});
