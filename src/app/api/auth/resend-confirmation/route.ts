import type { NextRequest } from "next/server";
import { enforceIdentityLimit, enforceRateLimit, jsonOk, parseBodyWithSchema } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/config";
import { requestSignupConfirmation } from "@/lib/services/auth";
import { forgotPasswordSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  const ipLimit = await enforceRateLimit(req, "auth:confirm", 10, 15 * 60_000);
  if (ipLimit) return ipLimit;
  const parsed = await parseBodyWithSchema(req, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const { email } = parsed.data;
  const limited = await enforceIdentityLimit("confirmation", email, 3, 3600000);
  if (limited) return limited;
  const confirmation = isSupabaseConfigured() ? await requestSignupConfirmation(email) : "unavailable";
  return jsonOk({ confirmation }, confirmation === "limited" ? 429 : confirmation === "requested" ? 202 : 503);
}
