import { jsonError, jsonOk, parseBodyWithSchema, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { resetPasswordSchema } from "@/lib/validation/schemas";
import { completePasswordReset } from "@/lib/services/auth";

export const POST = withRateLimit("auth.reset", async (_session, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, resetPasswordSchema);
  if (!parsed.ok) return parsed.response;

  const ok = await completePasswordReset(parsed.data.token, parsed.data.newPassword);
  if (!ok) {
    return jsonError("Reset token is invalid or has expired.", 400);
  }
  return jsonOk({ ok: true });
});
