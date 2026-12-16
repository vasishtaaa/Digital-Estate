import { enforceIdentityLimit, jsonOk, parseBodyWithSchema, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { forgotPasswordSchema } from "@/lib/validation/schemas";
import { requestPasswordReset } from "@/lib/services/auth";

export const POST = withRateLimit("auth.forgot", async (_session, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const throttled = await enforceIdentityLimit("reset", parsed.data.email, 3, 3600000);
  if (throttled) return throttled;

  const result = await requestPasswordReset(parsed.data.email);
  return jsonOk({
    message:
      "If an account exists for that email, a password reset link has been issued.",
    resetUrlPreview: result.resetUrlPreview,
  });
});
