import type { NextRequest } from "next/server";
import { enforceIdentityLimit, jsonOk, parseBodyWithSchema, withRateLimit } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/config";
import { requestSignupConfirmation } from "@/lib/services/auth";
import { forgotPasswordSchema } from "@/lib/validation/schemas";

export const POST = withRateLimit("auth.confirm", async (_session, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const { email } = parsed.data;
  const limited = await enforceIdentityLimit("confirmation", email, 3, 3600000);
  if (limited) return limited;
  const confirmation = isSupabaseConfigured() ? await requestSignupConfirmation(email) : "unavailable";
  return jsonOk({ confirmation }, confirmation === "limited" ? 429 : confirmation === "requested" ? 202 : 503);
});
