import { NextRequest } from "next/server";
import { z } from "zod";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { beginTotpEnrollment, confirmTotpEnrollment } from "@/lib/services/auth";
import { recordAuditEvent } from "@/lib/services/audit";
import { getDbRepo } from "@/lib/db/repository";

const mfaActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin") }),
  z.object({ action: z.literal("confirm"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal("disable") }),
]);

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "auth:mfa", 15, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, mfaActionSchema);
  if (!parsed.ok) return parsed.response;

  if (parsed.data.action === "begin") {
    const res = await beginTotpEnrollment(auth.user);
    return jsonOk(res);
  }

  if (parsed.data.action === "confirm") {
    const ok = await confirmTotpEnrollment(auth.user, parsed.data.code);
    if (!ok) {
      return jsonError("Invalid 6-digit verification code.", 400);
    }
    return jsonOk({ mfaEnabled: true });
  }

  await getDbRepo().updateProfile(auth.user.id, {
    mfa_enabled: false,
    mfa_secret_encrypted: null,
  });
  await recordAuditEvent({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.platform_role,
    action: "auth.mfa_disabled",
    resourceType: "profile",
    resourceId: auth.user.id,
    status: "success",
  });
  return jsonOk({ mfaEnabled: false });
}
