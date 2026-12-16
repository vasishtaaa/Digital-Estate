import { jsonOk, parseUuidParam, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { revokeActiveAccessGrant } from "@/lib/services/verification";

export const POST = withRateLimit("default.write", async (
  auth,
  _req: NextRequest,
  context: { params: Promise<{ grantId: string }> }
) => {
  const { grantId } = await context.params;
  const invalidId = parseUuidParam(grantId);
  if (invalidId) return invalidId;
  try {
    await revokeActiveAccessGrant(auth.user, grantId);
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
});
