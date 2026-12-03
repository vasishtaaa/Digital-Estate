import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getAdminOverviewData, requireAdmin } from "@/lib/services/admin";
import { recordAuditEvent } from "@/lib/services/audit";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_account_status"),
    userId: z.string().min(1),
    accountStatus: z.enum(["active", "suspended", "locked"]),
  }),
  z.object({
    action: z.literal("update_misuse_report"),
    reportId: z.string().min(1),
    status: z.enum(["open", "investigating", "resolved", "dismissed"]),
    adminNotes: z.string().max(1000).default(""),
  }),
]);

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  try {
    const data = await getAdminOverviewData(auth.user);
    return jsonOk(data);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Forbidden.",
      mapServiceErrorToStatus(err)
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  try {
    await requireAdmin(auth.user);
    if (auth.user.is_demo_account) return jsonError("Demo administration is read-only.", 403);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Forbidden.",
      mapServiceErrorToStatus(err)
    );
  }

  const parsed = await parseBodyWithSchema(req, adminActionSchema);
  if (!parsed.ok) return parsed.response;

  const repo = getDbRepo();

  if (parsed.data.action === "set_account_status") {
    if (parsed.data.userId === auth.user.id) {
      return jsonError("Administrators cannot suspend their own active account.", 400);
    }
    const updated = await repo.updateProfile(parsed.data.userId, {
      account_status: parsed.data.accountStatus,
    });
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "admin",
      action: `admin.account_${parsed.data.accountStatus}`,
      resourceType: "profile",
      resourceId: parsed.data.userId,
      status: "success",
    });
    return jsonOk({ user: updated });
  }

  const updatedReport = await repo.updateMisuseReport(parsed.data.reportId, {
    status: parsed.data.status,
    admin_notes: parsed.data.adminNotes,
    resolved_by: auth.user.id,
  });
  await recordAuditEvent({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: "admin",
    action: "admin.misuse_report_update",
    resourceType: "misuse_report",
    resourceId: parsed.data.reportId,
    status: "success",
    metadata: { status: parsed.data.status },
  });
  return jsonOk({ report: updatedReport });
}
