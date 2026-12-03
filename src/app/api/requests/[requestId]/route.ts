import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import {
  ownerCancelAccessRequest,
  releaseApprovedAccessRequest,
} from "@/lib/services/verification";

const requestActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
    reason: z.string().trim().min(5).max(1000),
  }),
  z.object({
    action: z.literal("release"),
  }),
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { requestId } = await context.params;
  const parsed = await parseBodyWithSchema(req, requestActionSchema);
  if (!parsed.ok) return parsed.response;

  try {
    if (parsed.data.action === "cancel") {
      const request = await ownerCancelAccessRequest({
        owner: auth.user,
        requestId,
        reason: parsed.data.reason,
      });
      return jsonOk({ request });
    }

    const result = await releaseApprovedAccessRequest({
      actor: auth.user,
      requestId,
    });
    return jsonOk(result);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Action failed.",
      mapServiceErrorToStatus(err)
    );
  }
}
