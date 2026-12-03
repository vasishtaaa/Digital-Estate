import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { beginTotpEnrollment, confirmTotpEnrollment } from "@/lib/services/auth";
import { getDbRepo } from "@/lib/db/repository";

const mfaActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin") }),
  z.object({ action: z.literal("confirm"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal("disable") }),
]);

export async function POST(req: NextRequest) {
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
  return jsonOk({ mfaEnabled: false });
}
