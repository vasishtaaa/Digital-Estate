import { auditIntegrity } from "@/lib/services/audit";
import { auditCursor, auditPageParams } from "@/lib/api/audit-page";
import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const repo = getDbRepo();

  const page = auditPageParams(req.nextUrl.searchParams);
  if (!page) return jsonError("Invalid audit page.", 400);
  const global = auth.user.platform_role === "admin" && !auth.user.is_demo_account && !estateId;
  const estate = global ? null : estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);
  if (!global && !estate) return estateId ? jsonError("Forbidden.", 403) : jsonOk({ estate: null, logs: [], nextCursor: null });

  const rows = await repo.listAuditLogs({ estateId: estate?.id, cursor: page.cursor, limit: page.limit + 1 });
  const logs = rows.slice(0, page.limit).map(entry => {
    const metadata_json = { ...entry.metadata_json };
    delete metadata_json._signature;
    return { ...entry, metadata_json, integrity: auditIntegrity(entry) };
  });
  return jsonOk({ estate, logs, nextCursor: rows.length > page.limit ? auditCursor(logs[logs.length - 1]) : null });
}
