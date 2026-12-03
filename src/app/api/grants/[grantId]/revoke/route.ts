import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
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
  try {
    await revokeActiveAccessGrant(auth.user, grantId);
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to revoke grant.",
      mapServiceErrorToStatus(err)
    );
  }
}
