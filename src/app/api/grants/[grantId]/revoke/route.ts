import { parseUuidParam } from "@/lib/api/http";
import { NextRequest } from "next/server";
import {
  jsonOk,
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { revokeActiveAccessGrant } from "@/lib/services/verification";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ grantId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { grantId } = await context.params;
  const invalidId = parseUuidParam(grantId);
  if (invalidId) return invalidId;
  try {
    await revokeActiveAccessGrant(auth.user, grantId);
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
