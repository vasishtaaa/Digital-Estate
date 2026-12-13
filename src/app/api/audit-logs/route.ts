import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { verifyAuditLogChain } from "@/lib/services/audit";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const repo = getDbRepo();

  if (auth.user.platform_role === "admin" && !auth.user.is_demo_account && !estateId) {
    const logs = await repo.listAuditLogs({ limit: 150 });
    return jsonOk({
      logs,
      chainStatus: verifyAuditLogChain(logs, { strictLinks: false }),
    });
  }

  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate) return jsonError("Forbidden.", 403);

  const logs = await repo.listAuditLogs({ estateId: estate.id, limit: 150 });
  return jsonOk({ estate, logs, chainStatus: verifyAuditLogChain(logs) });
}
