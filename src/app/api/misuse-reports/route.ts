import { NextRequest } from "next/server";
import { enforceIdentityLimit, jsonError, jsonOk, parseBodyWithSchema, requireApiAuth, toErrorResponse } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getAcceptedBeneficiaryForEstate, getAcceptedVerifierForEstate } from "@/lib/services/access-control";
import { recordAuditEvent } from "@/lib/services/audit";
import { misuseReportSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const limited = await enforceIdentityLimit("report", auth.user.id, 5, 3600000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, misuseReportSchema);
  if (!parsed.ok) return parsed.response;

  const repo = getDbRepo();
  const { estateId, category, details } = parsed.data;
  try {
    if (estateId) {
      const estate = await repo.getEstateById(estateId);
      if (!estate) return jsonError("You cannot attach a report to this estate.", 403);
      if (estate.owner_id !== auth.user.id) {
        const [beneficiary, verifier] = await Promise.all([
          getAcceptedBeneficiaryForEstate(estateId, auth.user),
          getAcceptedVerifierForEstate(estateId, auth.user),
        ]);
        if ((!beneficiary || beneficiary.revoked_at) && (!verifier || verifier.revoked_at)) {
          return jsonError("You cannot attach a report to this estate.", 403);
        }
      }
    }

    const report = await repo.createMisuseReport({
      estate_id: estateId ?? null,
      reported_by: auth.user.id,
      target_user_id: null,
      category,
      details,
      status: "open",
    });

    await recordAuditEvent({
      estateId: estateId ?? null,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.platform_role,
      action: "misuse_report.submit",
      resourceType: "misuse_report",
      resourceId: report.id,
      status: "success",
    });

    return jsonOk({ report }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
