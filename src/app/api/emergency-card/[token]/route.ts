import { NextRequest } from "next/server";
import { enforceRateLimit, jsonError, jsonOk } from "@/lib/api/http";
import { getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const limited = await enforceRateLimit(req, "emergency-card:public", 30, 60_000);
  if (limited) return limited;

  const { token } = await context.params;
  const card = await getSanitizedPublicEmergencyCard(token);
  if (!card) {
    return jsonError("Emergency card not found.", 404);
  }
  return jsonOk(card);
}
