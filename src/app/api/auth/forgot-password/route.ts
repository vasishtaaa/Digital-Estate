import { enforceIdentityLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonOk,
  parseBodyWithSchema,
} from "@/lib/api/http";
import { forgotPasswordSchema } from "@/lib/validation/schemas";
import { requestPasswordReset } from "@/lib/services/auth";

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "auth:forgot", 8, 60_000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const throttled = await enforceIdentityLimit("reset", parsed.data.email, 3, 3600000);
  if (throttled) return throttled;

  await requestPasswordReset(parsed.data.email);
  return jsonOk({
    message:
      "If an account exists for that email, a password reset link has been issued.",
  });
}
