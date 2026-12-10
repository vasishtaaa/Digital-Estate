import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { checkPublicEmergencyCardLimit, getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const limit = await checkPublicEmergencyCardLimit(req.headers);
  if (!limit.allowed) {
    const response = jsonError("Too many requests. Please wait before trying again.", 429);
    response.headers.set("Retry-After", String(limit.retryAfterSeconds));
    return response;
  }

  const { token } = await context.params;
  const card = await getSanitizedPublicEmergencyCard(token);
  const response = card ? jsonOk(card) : jsonError("Emergency card not found.", 404);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
