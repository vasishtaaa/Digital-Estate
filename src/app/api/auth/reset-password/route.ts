import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  parseBodyWithSchema,
} from "@/lib/api/http";
import { resetPasswordSchema } from "@/lib/validation/schemas";
import { completePasswordReset } from "@/lib/services/auth";

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "auth:reset", 10, 60_000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, resetPasswordSchema);
  if (!parsed.ok) return parsed.response;

  const ok = await completePasswordReset(parsed.data.token, parsed.data.newPassword);
  if (!ok) {
    return jsonError("Reset token is invalid or has expired.", 400);
  }
  return jsonOk({ ok: true });
}
