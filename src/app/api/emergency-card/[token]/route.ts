import { jsonError, jsonOk, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";

export const GET = withRateLimit("emergency-card:public", async (
  _session,
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) => {
  const { token } = await context.params;
  const card = await getSanitizedPublicEmergencyCard(token);
  const response = card ? jsonOk(card) : jsonError("Emergency card not found.", 404);
  response.headers.set("Cache-Control", "no-store");
  return response;
});
