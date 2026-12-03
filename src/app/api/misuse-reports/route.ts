import { NextRequest } from "next/server";
import { jsonOk, parseBodyWithSchema, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { recordAuditEvent } from "@/lib/services/audit";
import { misuseReportSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, misuseReportSchema);
  if (!parsed.ok) return parsed.response;

  const report = await getDbRepo().createMisuseReport({
    estate_id: parsed.data.estateId ?? null,
    reported_by: auth.user.id,
    target_user_id: null,
    category: parsed.data.category,
    details: parsed.data.details,
    status: "open",
  });

  await recordAuditEvent({
    estateId: parsed.data.estateId ?? null,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.platform_role,
    action: "misuse_report.submit",
    resourceType: "misuse_report",
    resourceId: report.id,
    status: "success",
  });

  return jsonOk({ report }, 201);
}
