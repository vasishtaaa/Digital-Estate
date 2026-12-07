import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { beginTotpEnrollment, confirmTotpEnrollment, disableMfa } from "@/lib/services/auth";


const mfaActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin") }),
  z.object({ action: z.literal("confirm"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal("disable"), password: z.string().max(128).optional(), code: z.string().max(6).optional() }),
]);

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, mfaActionSchema);
  if (!parsed.ok) return parsed.response;

  if (parsed.data.action === "begin") {
    if (auth.user.mfa_enabled) return jsonError("MFA already enabled.", 409);
    return jsonOk(await beginTotpEnrollment(auth.user));
  }

  if (parsed.data.action === "confirm") {
    const ok = await confirmTotpEnrollment(auth.user, parsed.data.code);
    if (!ok) {
      return jsonError("Invalid 6-digit verification code.", 400);
    }
    return jsonOk({ mfaEnabled: true });
  }

  const { password, code } = parsed.data;
  if (!password || !code || !await disableMfa(auth.user, auth.sessionId, password, code)) {
    return jsonError("Current password and a fresh authenticator code are required.", 403);
  }
  return jsonOk({ mfaEnabled: false });
}
